import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
        env: { PATH: `${bin}:${SYSTEM_PATH}`, HOME: root, PNPM_LOG: log, STUB_BIN: bin, ...env },
      });
    },
    /** Starts run.sh without waiting, for tests that interact with it while it runs. */
    start(env: Record<string, string> = {}) {
      const child = spawn('/bin/bash', [join(root, 'run.sh')], {
        cwd: root,
        env: { PATH: `${bin}:${SYSTEM_PATH}`, HOME: root, PNPM_LOG: log, STUB_BIN: bin, ...env },
      });
      cleanups.push(() => child.kill('SIGKILL'));
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
      const exited = new Promise<number | null>((done) => child.on('exit', (code) => done(code)));
      return { child, exited, output: () => ({ stdout, stderr }) };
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
    expect(result.stderr.trim()).toBe('pnpm was not found. Install it with "npm install -g pnpm@10" and run ./run.sh again.');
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

/**
 * A pnpm stand-in: logs every call, fails the Chrome install when asked, and
 * runs `stub-web` / `stub-worker` from the sandbox for the two start commands
 * (or exits at once when they are missing).
 */
const STUB_PNPM = `echo "$@" >> "$PNPM_LOG"
case "$*" in
  *"agent-browser install"*) exit "\${STUB_INSTALL_EXIT:-0}" ;;
  "local-tryon") exit "\${STUB_LOCAL_TRYON_EXIT:-0}" ;;
  *"next start"*) [ -x "$STUB_BIN/stub-web" ] && exec "$STUB_BIN/stub-web"; exit 0 ;;
  *"@stilindex/worker start"*) [ -x "$STUB_BIN/stub-worker" ] && exec "$STUB_BIN/stub-worker"; exit 0 ;;
esac
exit 0`;

/** A web app stand-in that answers HTTP on $PORT and records its process id. */
const STUB_WEB = `echo $$ > "$STUB_BIN/web.pid"
exec node -e 'require("node:http").createServer((q, s) => s.end("ok")).listen(Number(process.env.PORT), "127.0.0.1")'`;

const STUB_SLEEPING_WORKER = `echo $$ > "$STUB_BIN/worker.pid"
exec sleep 60`;

async function freePort(): Promise<number> {
  const { server, port } = await listen();
  await new Promise<void>((done) => server.close(() => done()));
  return port;
}

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const pidIn = (file: string): number => Number(readFileSync(file, 'utf8').trim());

async function until(check: () => boolean, ms = 15_000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((done) => setTimeout(done, 100));
  }
}

describe('run.sh setup, start and stop', () => {
  const ready = (box: ReturnType<typeof sandbox>) => {
    box.realNode();
    box.stub('pnpm', STUB_PNPM);
    return join(box.root, 'data dir');
  };

  it('keeps going when Chrome cannot be installed', async () => {
    const box = sandbox();
    const dataDir = ready(box);
    const result = box.run({ PORT: String(await freePort()), STILINDEX_DATA_DIR: dataDir, STUB_INSTALL_EXIT: '1' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'Chrome for agent-browser could not be installed. STILINDEX will still start on sample looks; crawling needs a browser backend. Try again later, or set AGENT_BROWSER_EXECUTABLE_PATH in .env (see docs/configuration.md).',
    );
    expect(result.stderr).toMatch(/The (web app|worker) stopped\./);
    const calls = readFileSync(box.log, 'utf8').trim().split('\n');
    expect(calls[0]).toBe('install --frozen-lockfile');
    expect(calls[1]).toContain('agent-browser install');
    expect(calls.slice(2, 6)).toEqual(['local-tryon', 'db:init', '--filter @stilindex/web build', '--filter @stilindex/worker backends']);
    expect(calls.some((call) => call.includes('next start'))).toBe(true);
    expect(existsSync(join(dataDir, '.chrome-installed'))).toBe(false);
  }, 30_000);

  it('keeps going when local try-on cannot be installed', async () => {
    const box = sandbox();
    const dataDir = ready(box);
    const result = box.run({ PORT: String(await freePort()), STILINDEX_DATA_DIR: dataDir, STUB_LOCAL_TRYON_EXIT: '1' });
    expect(result.stderr).toContain('Local try-on could not be installed. STILINDEX will still start; try-on can use a fal.ai key.');
    const calls = readFileSync(box.log, 'utf8').trim().split('\n');
    expect(calls.indexOf('local-tryon')).toBeGreaterThan(calls.findIndex((call) => call.includes('agent-browser install')));
    expect(calls).toContain('db:init');
    expect(calls.some((call) => call.includes('next start'))).toBe(true);
  }, 30_000);

  it('skips Chrome when asked, or when a Chrome path is set', async () => {
    const variants: Record<string, string>[] = [{ STILINDEX_SKIP_BROWSER: '1' }, { AGENT_BROWSER_EXECUTABLE_PATH: '/x' }];
    for (const env of variants) {
      const box = sandbox();
      const dataDir = ready(box);
      box.run({ PORT: String(await freePort()), STILINDEX_DATA_DIR: dataDir, ...env });
      expect(readFileSync(box.log, 'utf8')).not.toContain('agent-browser install');
    }
  }, 30_000);

  it('installs Chrome once', async () => {
    const box = sandbox();
    const dataDir = ready(box);
    box.run({ PORT: String(await freePort()), STILINDEX_DATA_DIR: dataDir });
    expect(existsSync(join(dataDir, '.chrome-installed'))).toBe(true);
    writeFileSync(box.log, '');
    box.run({ PORT: String(await freePort()), STILINDEX_DATA_DIR: dataDir });
    expect(readFileSync(box.log, 'utf8')).not.toContain('agent-browser install');
  }, 30_000);

  it('stops the other process and exits non-zero when one stops', async () => {
    const box = sandbox();
    const dataDir = ready(box);
    box.stub('stub-web', STUB_WEB);
    box.stub('stub-worker', 'sleep 2\nexit 3');
    const result = box.run({ PORT: String(await freePort()), STILINDEX_DATA_DIR: dataDir, STILINDEX_SKIP_BROWSER: '1' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('The worker stopped.');
    const web = pidIn(join(box.bin, 'web.pid'));
    await until(() => !isAlive(web));
  }, 30_000);

  it('stops both on Ctrl+C', async () => {
    const box = sandbox();
    const dataDir = ready(box);
    box.stub('stub-web', STUB_WEB);
    box.stub('stub-worker', STUB_SLEEPING_WORKER);
    const port = await freePort();
    const run = box.start({ PORT: String(port), STILINDEX_DATA_DIR: dataDir, STILINDEX_SKIP_BROWSER: '1' });
    await until(() => run.output().stdout.includes(`STILINDEX is running at http://127.0.0.1:${port}. Press Ctrl+C to stop.`));
    const web = pidIn(join(box.bin, 'web.pid'));
    const worker = pidIn(join(box.bin, 'worker.pid'));
    run.child.kill('SIGINT');
    expect(await run.exited).toBe(0);
    expect(run.output().stdout).toContain('Stopping STILINDEX…');
    await until(() => !isAlive(web) && !isAlive(worker));
  }, 30_000);
});

describe('run.sh data folder and build stamp', () => {
  /** A pnpm stand-in whose build writes a BUILD_ID, and whose start commands record the data folder they see. */
  const RECORDING_PNPM = `echo "$@" >> "$PNPM_LOG"
case "$*" in
  *"web build"*) mkdir -p apps/web/.next && echo id > apps/web/.next/BUILD_ID ;;
  *"next start"*) echo "$STILINDEX_DATA_DIR" > "$STUB_BIN/web-data-dir" ;;
  *"@stilindex/worker start"*) echo "$STILINDEX_DATA_DIR" > "$STUB_BIN/worker-data-dir" ;;
esac
exit 0`;

  const gitIn = (cwd: string, ...args: string[]) =>
    spawnSync('git', args, { cwd, encoding: 'utf8', env: { PATH: SYSTEM_PATH, HOME: cwd, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });

  it('gives both processes the same absolute data folder when a relative one is set', async () => {
    const box = sandbox();
    box.realNode();
    box.stub('pnpm', RECORDING_PNPM);
    box.run({ PORT: String(await freePort()), STILINDEX_DATA_DIR: 'my data', STILINDEX_SKIP_BROWSER: '1' });
    const web = readFileSync(join(box.bin, 'web-data-dir'), 'utf8').trim();
    const worker = readFileSync(join(box.bin, 'worker-data-dir'), 'utf8').trim();
    expect(web).toBe(join(box.root, 'my data'));
    expect(worker).toBe(web);
  }, 30_000);

  it('rebuilds after local edits are reverted', async () => {
    const box = sandbox();
    box.realNode();
    box.stub('pnpm', RECORDING_PNPM);
    writeFileSync(join(box.root, '.gitignore'), 'bin/\npnpm.log\ndata/\napps/web/.next/\n');
    gitIn(box.root, 'init', '-q');
    gitIn(box.root, 'add', '.');
    gitIn(box.root, 'commit', '-qm', 'start');
    const env = { STILINDEX_SKIP_BROWSER: '1' };
    const builds = () => readFileSync(box.log, 'utf8').split('\n').filter((call) => call.includes('web build')).length;

    box.run({ ...env, PORT: String(await freePort()) });
    expect(builds()).toBe(1);
    box.run({ ...env, PORT: String(await freePort()) });
    expect(builds()).toBe(1);
    writeFileSync(join(box.root, 'edit.txt'), 'local change');
    box.run({ ...env, PORT: String(await freePort()) });
    expect(builds()).toBe(2);
    rmSync(join(box.root, 'edit.txt'));
    box.run({ ...env, PORT: String(await freePort()) });
    expect(builds()).toBe(3);
  }, 30_000);
});
