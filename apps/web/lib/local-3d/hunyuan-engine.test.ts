import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RunnerError, type Exec, type ExecResult } from '@stilindex/parsers';
import { Model3dError } from './engine';
import { createHunyuanEngine, type HunyuanEngineDeps } from './hunyuan-engine';

const ok = (stdout = ''): ExecResult => ({ stdout, stderr: '', exitCode: 0 });

const dirs: string[] = [];
function tmp(): string {
  const dir = mkdtempSync(join(tmpdir(), 'hunyuan-test-'));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop() as string, { recursive: true, force: true });
});

function deps(exec: Exec, over: Partial<HunyuanEngineDeps> = {}): HunyuanEngineDeps {
  return { exec, python: '/hy/venv/bin/python', repo: '/hy', weightsPresent: true, ...over };
}

describe('hunyuan engine status', () => {
  it('is missing when no install directory is configured', async () => {
    expect(await createHunyuanEngine(deps(async () => ok(), { repo: null, python: null })).status()).toMatchObject({
      usable: false,
      code: 'missing',
    });
  });

  it('is no-model when the shape weights are absent', async () => {
    expect(await createHunyuanEngine(deps(async () => ok(), { weightsPresent: false })).status()).toMatchObject({
      usable: false,
      code: 'no-model',
    });
  });

  it('is usable when the install and shape weights are present', async () => {
    expect(await createHunyuanEngine(deps(async () => ok())).status()).toEqual({ usable: true });
  });
});

describe('hunyuan engine generate', () => {
  const input = (output: string) => ({ image: '/in.png', output, dir: '/run', signal: new AbortController().signal });

  it('runs the driver and resolves when the glb is written', async () => {
    const out = join(tmp(), 'out.glb');
    const exec: Exec = async (_file, args) => {
      expect(args[0]).toBe('-c');
      expect(args).toContain('--repo');
      expect(args).toContain('/hy');
      writeFileSync(out, 'GLB');
      return ok();
    };
    await expect(createHunyuanEngine(deps(exec)).generate(input(out))).resolves.toBeUndefined();
  });

  it('passes --texture to the driver when texturing is enabled', async () => {
    const out = join(tmp(), 'out.glb');
    let seen: readonly string[] = [];
    const exec: Exec = async (_file, args) => {
      seen = args;
      writeFileSync(out, 'GLB');
      return ok();
    };
    await createHunyuanEngine(deps(exec, { texture: true })).generate(input(out));
    expect(seen).toContain('--texture');
  });

  it('omits --texture when texturing is off', async () => {
    const out = join(tmp(), 'out.glb');
    let seen: readonly string[] = [];
    const exec: Exec = async (_file, args) => {
      seen = args;
      writeFileSync(out, 'GLB');
      return ok();
    };
    await createHunyuanEngine(deps(exec)).generate(input(out));
    expect(seen).not.toContain('--texture');
  });

  it('paints a segmented garment flat instead of texturing it, even when texturing is on', async () => {
    const out = join(tmp(), 'out.glb');
    let seen: readonly string[] = [];
    const exec: Exec = async (_file, args) => {
      seen = args;
      writeFileSync(out, 'GLB');
      return ok();
    };
    await createHunyuanEngine(deps(exec, { texture: true })).generate({ ...input(out), segment: 'upper' });
    expect(seen).toContain('--flat-color');
    expect(seen).not.toContain('--texture');
  });

  it('maps an out-of-memory exit to local-memory', async () => {
    const exec: Exec = async () => ({ stdout: '', stderr: 'MPS backend out of memory', exitCode: 1 });
    await expect(createHunyuanEngine(deps(exec)).generate(input('/nope.glb'))).rejects.toMatchObject({ code: 'local-memory' });
  });

  it('maps a cancelled run to timeout', async () => {
    const exec: Exec = async () => {
      throw new RunnerError('timeout', 'ran too long');
    };
    const gen = createHunyuanEngine(deps(exec)).generate(input('/nope.glb'));
    await expect(gen).rejects.toBeInstanceOf(Model3dError);
    await expect(createHunyuanEngine(deps(exec)).generate(input('/nope.glb'))).rejects.toMatchObject({ code: 'timeout' });
  });

  it('is local-missing when no install directory is configured', async () => {
    await expect(createHunyuanEngine(deps(async () => ok(), { repo: null, python: null })).generate(input('/nope.glb'))).rejects.toMatchObject({
      code: 'local-missing',
    });
  });

  it('fails bad-answer when the driver exits 0 but writes no glb', async () => {
    const exec: Exec = async () => ok();
    await expect(createHunyuanEngine(deps(exec)).generate(input(join(tmp(), 'missing.glb')))).rejects.toMatchObject({
      code: 'bad-answer',
    });
  });
});
