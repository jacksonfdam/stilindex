import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const RUN_SH = resolve(import.meta.dirname, '../run.sh');
const SYSTEM_PATH = '/usr/bin:/bin';

const cleanups: (() => void)[] = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()!();
});

/** A copy of run.sh in a fresh directory whose name has a space, like many real checkouts. */
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'stilindex run-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  copyFileSync(RUN_SH, join(root, 'run.sh'));
  const log = join(root, 'pnpm.log');
  writeFileSync(log, '');
  return {
    root,
    bin,
    log,
    /** Puts an executable shell script named `name` on the sandbox PATH. */
    stub(name: string, body: string) {
      const file = join(bin, name);
      writeFileSync(file, `#!/bin/sh\n${body}\n`);
      chmodSync(file, 0o755);
    },
    /** Puts this test's own Node.js on the sandbox PATH, and nothing else from its directory. */
    realNode() {
      symlinkSync(process.execPath, join(bin, 'node'));
    },
    run(env: Record<string, string> = {}) {
      return spawnSync('/bin/bash', [join(root, 'run.sh')], {
        cwd: root,
        encoding: 'utf8',
        timeout: 20_000,
        env: { PATH: `${bin}:${SYSTEM_PATH}`, HOME: root, PNPM_LOG: log, ...env },
      });
    },
  };
}

const LOGGING_PNPM = 'echo "$@" >> "$PNPM_LOG"';

async function listen(): Promise<{ server: Server; port: number }> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  cleanups.push(() => server.close());
  const address = server.address();
  if (typeof address !== 'object' || address === null) throw new Error('no port');
  return { server, port: address.port };
}

describe('run.sh prerequisites', () => {
  it('stops when Node.js is missing', () => {
    const box = sandbox();
    const result = box.run();
    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toBe(
      'Node.js was not found. Install Node.js 22.13 or later from https://nodejs.org and run ./run.sh again.',
    );
  });

  it('stops when Node.js is too old', () => {
    const box = sandbox();
    box.stub('node', 'echo v20.11.0');
    const result = box.run();
    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toBe(
      'STILINDEX needs Node.js 22.13 or later (found v20.11.0). Install it from https://nodejs.org and run ./run.sh again.',
    );
  });

  it('stops when pnpm is missing', () => {
    const box = sandbox();
    box.realNode();
    const result = box.run();
    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toBe('pnpm was not found. Run "corepack enable" (it comes with Node.js) and run ./run.sh again.');
  });

  it('stops before installing when the port is taken', async () => {
    const box = sandbox();
    box.realNode();
    box.stub('pnpm', LOGGING_PNPM);
    const { port } = await listen();
    const result = box.run({ PORT: String(port) });
    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toBe(`Port ${port} is already in use. Stop what is using it, or pick another port: PORT=3100 ./run.sh`);
    expect(readFileSync(box.log, 'utf8')).toBe('');
  });

  it('refuses a port that is not a number', () => {
    const box = sandbox();
    box.realNode();
    box.stub('pnpm', LOGGING_PNPM);
    for (const port of ['abc', '80', '70000']) {
      const result = box.run({ PORT: port });
      expect(result.status).toBe(1);
      expect(result.stderr.trim()).toBe('PORT must be a number between 1024 and 65535.');
    }
  });
});
