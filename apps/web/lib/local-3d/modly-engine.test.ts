import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RunnerError, type Exec, type ExecResult } from '@stilindex/parsers';
import { Model3dError } from './engine';
import { createModlyEngine, type ModlyEngineDeps } from './modly-engine';

const ok = (stdout = ''): ExecResult => ({ stdout, stderr: '', exitCode: 0 });

const dirs: string[] = [];
function tmp(): string {
  const dir = mkdtempSync(join(tmpdir(), 'modly-test-'));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop() as string, { recursive: true, force: true });
});

function deps(exec: Exec, over: Partial<ModlyEngineDeps> = {}): ModlyEngineDeps {
  return { exec, python: 'python3', agent: '/modly/tools/modly-cli/agent.py', model: 'auto', ...over };
}

describe('modly engine status', () => {
  it('is missing when no agent path is configured', async () => {
    const engine = createModlyEngine(deps(async () => ok(), { agent: null }));
    expect(await engine.status()).toMatchObject({ usable: false, code: 'missing' });
  });

  it('is offline when health exits non-zero', async () => {
    const exec: Exec = async (_f, args) => (args.includes('health') ? { stdout: '', stderr: '', exitCode: 1 } : ok());
    expect(await createModlyEngine(deps(exec)).status()).toMatchObject({ usable: false, code: 'offline' });
  });

  it('has no model when the model list is empty', async () => {
    const exec: Exec = async (_f, args) => {
      if (args.includes('health')) return ok('{"ok":true,"health":{"status":"ok"}}');
      if (args.includes('model')) return ok('{"models":[],"ok":true}');
      return ok();
    };
    expect(await createModlyEngine(deps(exec)).status()).toMatchObject({ usable: false, code: 'no-model' });
  });

  it('is usable when health is up and a model is installed', async () => {
    const exec: Exec = async (_f, args) => {
      if (args.includes('health')) return ok('{"ok":true,"health":{"status":"ok"}}');
      if (args.includes('model')) return ok('{"models":[{"id":"triposg"}],"ok":true}');
      return ok();
    };
    expect(await createModlyEngine(deps(exec)).status()).toEqual({ usable: true });
  });
});

describe('modly engine generate', () => {
  const input = (output: string) => ({ image: '/in.png', output, dir: '/run', signal: new AbortController().signal });

  it('resolves when the build exits 0 and writes the glb', async () => {
    const out = join(tmp(), 'out.glb');
    const exec: Exec = async (_f, args) => {
      expect(args).toContain('--model');
      expect(args).toContain('glb');
      writeFileSync(out, 'GLB');
      return ok();
    };
    await expect(createModlyEngine(deps(exec)).generate(input(out))).resolves.toBeUndefined();
  });

  it('maps an out-of-memory exit to local-memory', async () => {
    const exec: Exec = async () => ({ stdout: '', stderr: 'MPS backend out of memory', exitCode: 1 });
    await expect(createModlyEngine(deps(exec)).generate(input('/nope.glb'))).rejects.toMatchObject({
      code: 'local-memory',
    });
  });

  it('maps a cancelled run to timeout', async () => {
    const exec: Exec = async () => {
      throw new RunnerError('timeout', 'ran too long');
    };
    await expect(createModlyEngine(deps(exec)).generate(input('/nope.glb'))).rejects.toBeInstanceOf(Model3dError);
    await expect(createModlyEngine(deps(exec)).generate(input('/nope.glb'))).rejects.toMatchObject({ code: 'timeout' });
  });

  it('fails bad-answer when the build exits 0 but writes no glb', async () => {
    const exec: Exec = async () => ok();
    await expect(createModlyEngine(deps(exec)).generate(input(join(tmp(), 'missing.glb')))).rejects.toMatchObject({
      code: 'bad-answer',
    });
  });
});
