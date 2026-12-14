import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { EngineError, type GenerateInput, type LocalEngine } from './engine';
import { ImageFetchError } from './fetch-image';
import { localTryOnPaths, type LocalTryOnPaths } from './paths';
import { createRunManager, type RunManager, type RunPiece } from './runs';
import type { LocalStatus } from './status';

const USABLE: LocalStatus = { usable: true, untested: false, version: 'test-engine 1' };

const image = (colour = '#cc3366') =>
  sharp({ create: { width: 60, height: 80, channels: 3, background: colour } })
    .jpeg()
    .toBuffer()
    .then((buffer) => new Uint8Array(buffer));

const pngBytes = () => sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer();

let paths: LocalTryOnPaths;
let clock: number;

beforeEach(() => {
  paths = localTryOnPaths(mkdtempSync(join(tmpdir(), 'stilindex-runs-')));
  clock = 0;
  mkdirSync(paths.root, { recursive: true });
});

/** An engine stand-in that writes the image it was asked for. */
const writesImage = async (input: GenerateInput): Promise<void> => {
  writeFileSync(input.output, await pngBytes());
};

/** An engine stand-in that runs until the run is stopped. */
const runsUntilStopped = (input: GenerateInput): Promise<void> =>
  new Promise((_resolve, reject) => input.signal.addEventListener('abort', () => reject(new Error('stopped'))));

const engine = (generate: LocalEngine['generate'] = writesImage, status: LocalEngine['status'] = async () => USABLE): LocalEngine => ({
  status,
  generate,
});

function manager(localEngine: LocalEngine = engine(), overrides: Partial<Parameters<typeof createRunManager>[0]> = {}): RunManager {
  return createRunManager({ engine: localEngine, paths, now: () => clock, timeoutMs: 900_000, abandonAfterMs: 60_000, ...overrides });
}

const piece = async (overrides: Partial<RunPiece> = {}): Promise<RunPiece> => {
  const bytes = await image();
  return { category: 'top', title: 'Linen shirt', load: async () => bytes, ...overrides };
};

async function start(runs: RunManager, pieces?: RunPiece[]) {
  const started = runs.start({ photo: await image('#ffffff'), pieces: pieces ?? [await piece()] });
  if ('busy' in started) throw new Error('busy');
  return started.id;
}

const settled = async (runs: RunManager, id: string) => {
  await vi.waitFor(() => expect(runs.get(id)?.status).not.toBe('running'), { timeout: 5_000 });
  return runs.get(id)!;
};

const filesIn = (id: string) => readdirSync(join(paths.runs, id)).sort();

describe('run manager', () => {
  it('runs the engine and keeps only the finished image', async () => {
    const runs = manager();
    const id = await start(runs);
    expect(runs.get(id)?.status).toBe('running');
    expect(await settled(runs, id)).toMatchObject({ id, status: 'done' });
    expect(filesIn(id)).toEqual(['out.png']);
    expect(runs.imagePath(id)).toBe(join(paths.runs, id, 'out.png'));
  });

  it('hands the engine the references, prompt, size and seed', async () => {
    let seen: GenerateInput | undefined;
    const runs = manager(
      engine(async (input) => {
        seen = input;
        await writesImage(input);
      }),
    );
    const id = await start(runs);
    await settled(runs, id);
    expect(seen?.references).toHaveLength(2);
    expect(seen?.references[0]).toBe(join(paths.runs, id, 'person.png'));
    expect(seen?.output).toBe(join(paths.runs, id, 'out.png'));
    expect(seen?.prompt).toContain('the top');
    expect(seen?.size.width).toBeGreaterThan(0);
    expect(seen?.seed).toBeGreaterThanOrEqual(0);
  });

  it('refuses a second run while one is going', async () => {
    const runs = manager(engine(runsUntilStopped));
    const first = await start(runs);
    expect(runs.start({ photo: await image(), pieces: [await piece()] })).toEqual({ busy: first });
    runs.cancel(first);
  });

  it('stops a run on request and deletes its inputs', async () => {
    const runs = manager(engine(runsUntilStopped));
    const id = await start(runs);
    await vi.waitFor(() => expect(existsSync(join(paths.runs, id, 'person-input'))).toBe(true));
    expect(runs.cancel(id)).toBe(true);
    expect(await settled(runs, id)).toEqual({ id, status: 'failed', code: 'timeout', message: 'The run was stopped.' });
    expect(filesIn(id)).toEqual([]);
  });

  it('stops and reports a run that runs past the time limit', async () => {
    const runs = manager(engine(runsUntilStopped), { timeoutMs: 120 });
    const result = await settled(runs, await start(runs));
    expect(result).toMatchObject({ status: 'failed', code: 'timeout' });
    if (result.status === 'failed') expect(result.message).toContain('longer than');
  });

  it('stops a run nobody has asked about for a minute', async () => {
    const runs = manager(engine(runsUntilStopped));
    const id = await start(runs);
    clock = 30_000;
    runs.get(id);
    clock = 80_000;
    runs.sweep();
    expect(runs.get(id)?.status).toBe('running');
    clock = 150_000;
    runs.sweep();
    expect(await settled(runs, id)).toMatchObject({ status: 'failed', code: 'timeout' });
  });

  it('names the piece whose picture the store would not give', async () => {
    const runs = manager();
    const blocked = await piece({
      title: 'Wool coat',
      load: async () => {
        throw new ImageFetchError('http', 'The store answered 403.');
      },
    });
    expect(await settled(runs, await start(runs, [blocked]))).toEqual({
      id: expect.any(String),
      status: 'failed',
      code: 'unreachable-image',
      message: 'The store did not let this computer download the picture of Wool coat.',
      pieceTitle: 'Wool coat',
    });
  });

  it('reports the engine running out of memory', async () => {
    const runs = manager(
      engine(async () => {
        throw new EngineError('local-memory', 'This computer ran out of memory for the model.');
      }),
    );
    expect(await settled(runs, await start(runs))).toMatchObject({ status: 'failed', code: 'local-memory' });
  });

  it('reports a run that ends without an image', async () => {
    const runs = manager(engine(async () => undefined));
    expect(await settled(runs, await start(runs))).toMatchObject({ status: 'failed', code: 'bad-answer' });
  });

  it('refuses to start when local try-on is not usable', async () => {
    const runs = manager(engine(writesImage, async () => ({ usable: false, code: 'broken', message: 'Local try-on is incomplete.' })));
    expect(await settled(runs, await start(runs))).toMatchObject({ status: 'failed', code: 'local-missing', message: 'Local try-on is incomplete.' });
  });

  it('keeps only the ten most recent finished runs', async () => {
    const runs = manager();
    const ids: string[] = [];
    for (let i = 0; i < 11; i++) {
      clock = i * 1000;
      const id = await start(runs);
      await settled(runs, id);
      ids.push(id);
    }
    expect(existsSync(join(paths.runs, ids[0]!))).toBe(false);
    expect(readdirSync(paths.runs)).toHaveLength(10);
  });

  it('deletes the inputs a killed server left behind', () => {
    const left = join(paths.runs, '0b6ea9a0-46b4-4e35-9e7a-2cbd3c43a6cb');
    mkdirSync(left, { recursive: true });
    writeFileSync(join(left, 'person-input'), 'photo');
    writeFileSync(join(left, 'out.png'), 'image');
    manager();
    expect(readdirSync(left)).toEqual(['out.png']);
  });

  it('ignores a stray file in the runs folder at start-up', () => {
    const left = join(paths.runs, 'a1b2c3d4-0000-0000-0000-000000000000');
    mkdirSync(left, { recursive: true });
    writeFileSync(join(left, 'person-input'), 'photo');
    writeFileSync(join(left, 'out.png'), 'image');
    // macOS Finder drops a .DS_Store file beside the run folders.
    writeFileSync(join(paths.runs, '.DS_Store'), 'junk');
    expect(() => manager()).not.toThrow();
    expect(readdirSync(left)).toEqual(['out.png']);
  });
});
