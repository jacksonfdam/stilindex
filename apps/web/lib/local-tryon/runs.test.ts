import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RunnerError, type Exec } from '@stilindex/parsers';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageFetchError } from './fetch-image';
import type { InstalledRecord } from './install';
import { localTryOnPaths, type LocalTryOnPaths } from './paths';
import { createRunManager, type RunManager, type RunPiece } from './runs';
import type { LocalStatus } from './status';

const USABLE: LocalStatus = { usable: true, untested: false, version: 'sd 682da3a' };

const image = (colour = '#cc3366') =>
  sharp({ create: { width: 60, height: 80, channels: 3, background: colour } })
    .jpeg()
    .toBuffer()
    .then((buffer) => new Uint8Array(buffer));

let paths: LocalTryOnPaths;
let clock: number;

beforeEach(() => {
  paths = localTryOnPaths(mkdtempSync(join(tmpdir(), 'stilindex-runs-')));
  clock = 0;
  mkdirSync(paths.root, { recursive: true });
  const record: InstalledRecord = {
    manifestVersion: 1,
    platform: 'darwin-arm64',
    size: 'q8',
    files: [
      { id: 'diffusion-q8', path: 'models/d.gguf', bytes: 1, sha256: 'a'.repeat(64) },
      { id: 'text-encoder', path: 'models/t.gguf', bytes: 1, sha256: 'a'.repeat(64) },
      { id: 'vae', path: 'models/v.safetensors', bytes: 1, sha256: 'a'.repeat(64) },
    ],
    installedAt: '2026-12-08T10:00:00.000Z',
  };
  writeFileSync(paths.installed, JSON.stringify(record));
});

/** An sd-cli stand-in that writes the image it was asked for. */
const writesImage: Exec = async (_file, args) => {
  writeFileSync(args[args.indexOf('-o') + 1]!, await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer());
  return { stdout: '', stderr: '', exitCode: 0 };
};

/** An sd-cli stand-in that runs until it is stopped. */
const runsUntilStopped: Exec = (_file, _args, options) =>
  new Promise((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(new RunnerError('cancelled', 'sd-cli was stopped.'))));

function manager(exec: Exec = writesImage, overrides: Partial<Parameters<typeof createRunManager>[0]> = {}): RunManager {
  return createRunManager({ exec, paths, status: async () => USABLE, now: () => clock, timeoutMs: 900_000, abandonAfterMs: 60_000, ...overrides });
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
  it('runs sd-cli and keeps only the finished image', async () => {
    const runs = manager();
    const id = await start(runs);
    expect(runs.get(id)?.status).toBe('running');
    expect(await settled(runs, id)).toMatchObject({ id, status: 'done' });
    expect(filesIn(id)).toEqual(['out.png']);
    expect(runs.imagePath(id)).toBe(join(paths.runs, id, 'out.png'));
  });

  it('passes the installed model files and the time limit to sd-cli', async () => {
    let seen: { args: string[]; timeoutMs: number } | undefined;
    const runs = manager(async (file, args, options) => {
      seen = { args, timeoutMs: options.timeoutMs };
      return writesImage(file, args, options);
    });
    await settled(runs, await start(runs));
    expect(seen?.args[seen.args.indexOf('--diffusion-model') + 1]).toBe(join(paths.root, 'models/d.gguf'));
    expect(seen?.args[seen.args.indexOf('--llm') + 1]).toBe(join(paths.root, 'models/t.gguf'));
    expect(seen?.timeoutMs).toBe(900_000);
  });

  it('refuses a second run while one is going', async () => {
    const runs = manager(runsUntilStopped);
    const first = await start(runs);
    expect(runs.start({ photo: await image(), pieces: [await piece()] })).toEqual({ busy: first });
    runs.cancel(first);
  });

  it('stops a run on request and deletes its inputs', async () => {
    const runs = manager(runsUntilStopped);
    const id = await start(runs);
    await vi.waitFor(() => expect(existsSync(join(paths.runs, id, 'person.png'))).toBe(true));
    expect(runs.cancel(id)).toBe(true);
    expect(await settled(runs, id)).toEqual({ id, status: 'failed', code: 'timeout', message: 'The run was stopped.' });
    expect(filesIn(id)).toEqual([]);
  });

  it('reports a run that ran past the time limit', async () => {
    const runs = manager(async () => {
      throw new RunnerError('timeout', 'sd-cli did not finish within 900 s.');
    });
    expect(await settled(runs, await start(runs))).toMatchObject({ status: 'failed', code: 'timeout', message: expect.stringContaining('15 minutes') });
  });

  it('stops a run nobody has asked about for a minute', async () => {
    const runs = manager(runsUntilStopped);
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

  it('reports running out of memory', async () => {
    const runs = manager(async () => ({ stdout: '', stderr: 'ggml_metal: out of memory', exitCode: 1 }));
    expect(await settled(runs, await start(runs))).toMatchObject({ status: 'failed', code: 'local-memory' });
  });

  it('reports a run that ends without an image', async () => {
    const runs = manager(async () => ({ stdout: '', stderr: '', exitCode: 0 }));
    expect(await settled(runs, await start(runs))).toMatchObject({ status: 'failed', code: 'bad-answer' });
  });

  it('refuses to start when local try-on is not usable', async () => {
    const runs = manager(writesImage, { status: async () => ({ usable: false, code: 'broken', message: 'Local try-on is incomplete.' }) });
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
    writeFileSync(join(left, 'person.png'), 'photo');
    writeFileSync(join(left, 'out.png'), 'image');
    manager();
    expect(readdirSync(left)).toEqual(['out.png']);
  });
});
