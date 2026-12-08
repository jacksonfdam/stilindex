import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Model3dError, type Local3dEngine, type Model3dInput } from './engine';
import { local3dPaths, type Local3dPaths } from './paths';
import { createModel3dRunManager, type Model3dRunManager } from './runs';
import type { Local3dStatus } from './status';

const USABLE: Local3dStatus = { usable: true };

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

let paths: Local3dPaths;
let clock: number;

beforeEach(() => {
  paths = local3dPaths(mkdtempSync(join(tmpdir(), 'stilindex-3d-')));
  clock = 0;
  mkdirSync(paths.root, { recursive: true });
});

const writesGlb = (input: Model3dInput) => {
  writeFileSync(input.output, 'GLB');
  return Promise.resolve();
};

const runsUntilStopped = (input: Model3dInput): Promise<void> =>
  new Promise((_resolve, reject) => input.signal.addEventListener('abort', () => reject(new Error('stopped'))));

const engine = (generate: Local3dEngine['generate'] = writesGlb, status: Local3dEngine['status'] = async () => USABLE): Local3dEngine => ({
  status,
  generate,
});

function manager(localEngine: Local3dEngine = engine(), overrides: Partial<Parameters<typeof createModel3dRunManager>[0]> = {}): Model3dRunManager {
  return createModel3dRunManager({ engine: localEngine, paths, now: () => clock, timeoutMs: 900_000, abandonAfterMs: 60_000, ...overrides });
}

function start(runs: Model3dRunManager) {
  const started = runs.start({ image: png() });
  if ('busy' in started) throw new Error('busy');
  return started.id;
}

const settled = async (runs: Model3dRunManager, id: string) => {
  await vi.waitFor(() => expect(runs.get(id)?.status).not.toBe('running'), { timeout: 5_000 });
  return runs.get(id)!;
};

describe('model3d run manager', () => {
  it('runs the engine and keeps only the finished glb', async () => {
    const runs = manager();
    const id = start(runs);
    expect(runs.get(id)?.status).toBe('running');
    expect(await settled(runs, id)).toMatchObject({ id, status: 'done' });
    expect(readdirSync(join(paths.runs, id))).toEqual(['out.glb']);
    expect(runs.glbPath(id)).toBe(join(paths.runs, id, 'out.glb'));
  });

  it('hands the engine the input image path and the glb output path', async () => {
    let seen: Model3dInput | undefined;
    const runs = manager(
      engine((input) => {
        seen = input;
        return writesGlb(input);
      }),
    );
    const id = start(runs);
    await settled(runs, id);
    expect(seen?.image).toBe(join(paths.runs, id, 'input.png'));
    expect(seen?.output).toBe(join(paths.runs, id, 'out.glb'));
  });

  it('refuses a second build while one is going', () => {
    const runs = manager(engine(runsUntilStopped));
    const first = start(runs);
    expect(runs.start({ image: png() })).toEqual({ busy: first });
    runs.cancel(first);
  });

  it('stops a build on request and deletes its inputs', async () => {
    const runs = manager(engine(runsUntilStopped));
    const id = start(runs);
    await vi.waitFor(() => expect(existsSync(join(paths.runs, id, 'input.png'))).toBe(true));
    expect(runs.cancel(id)).toBe(true);
    expect(await settled(runs, id)).toMatchObject({ id, status: 'failed', code: 'timeout' });
    expect(readdirSync(join(paths.runs, id))).toEqual([]);
  });

  it('reports the engine running out of memory', async () => {
    const runs = manager(
      engine(async () => {
        throw new Model3dError('local-memory', 'This computer ran out of memory for the model.');
      }),
    );
    expect(await settled(runs, start(runs))).toMatchObject({ status: 'failed', code: 'local-memory' });
  });

  it('reports a build that ends without a glb', async () => {
    const runs = manager(engine(async () => undefined));
    expect(await settled(runs, start(runs))).toMatchObject({ status: 'failed', code: 'bad-answer' });
  });

  it('refuses to start when local 3D is not usable', async () => {
    const runs = manager(engine(writesGlb, async () => ({ usable: false, code: 'offline', message: 'Start Modly, then reload.' })));
    expect(await settled(runs, start(runs))).toMatchObject({ status: 'failed', code: 'local-missing', message: 'Start Modly, then reload.' });
  });
});
