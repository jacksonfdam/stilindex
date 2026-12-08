import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeProduct } from '@stilindex/core/testing';
import { upsertProducts } from '@stilindex/db';
import type { Exec } from '@stilindex/parsers';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getContext } from '@/lib/server/context';
import { localTryOnPaths } from '@/lib/local-tryon/paths';
import { createRunManager, useRunManager } from '@/lib/local-tryon/runs';
import type { LocalStatus } from '@/lib/local-tryon/status';
import { REFUSAL_TEXT } from '@/lib/tryon/eligibility';
import { routeParams, withTempDataDir } from '@/tests/temp-data-dir';
import { DELETE, GET } from './[id]/route';
import { GET as IMAGE } from './[id]/image/route';
import { POST } from './route';

const status = vi.hoisted(() => ({ current: { usable: true, untested: false, version: 'sd' } as LocalStatus }));
const fetched = vi.hoisted(() => ({ urls: [] as string[] }));

vi.mock('@/lib/local-tryon/status', () => ({ localTryOnStatus: async () => status.current }));
vi.mock('@/lib/local-tryon/fetch-image', async (original) => ({
  ...(await original<typeof import('@/lib/local-tryon/fetch-image')>()),
  fetchStoreImage: async (url: string) => {
    fetched.urls.push(url);
    return { bytes: new Uint8Array(await sharp({ create: { width: 30, height: 40, channels: 3, background: '#123456' } }).jpeg().toBuffer()), type: 'image/jpeg' };
  },
}));

withTempDataDir();

const jpeg = async () => new Uint8Array(await sharp({ create: { width: 60, height: 80, channels: 3, background: '#ffffff' } }).jpeg().toBuffer());

/** sd-cli stand-ins: one that writes an image, one that runs until it is stopped. */
const writesImage: Exec = async (_file, args) => {
  writeFileSync(args[args.indexOf('-o') + 1]!, await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer());
  return { stdout: '', stderr: '', exitCode: 0 };
};
const hangs: Exec = (_file, _args, options) => new Promise((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(new Error('stopped'))));

function useManager(exec: Exec) {
  const paths = localTryOnPaths(mkdtempSync(join(tmpdir(), 'stilindex-route-runs-')));
  mkdirSync(paths.root, { recursive: true });
  writeFileSync(
    paths.installed,
    JSON.stringify({
      manifestVersion: 1,
      platform: 'darwin-arm64',
      size: 'q8',
      files: ['diffusion-q8', 'text-encoder', 'vae'].map((id) => ({ id, path: `models/${id}`, bytes: 1, sha256: 'a'.repeat(64) })),
      installedAt: '2026-12-08T10:00:00.000Z',
    }),
  );
  useRunManager(createRunManager({ exec, paths, status: async () => status.current, now: Date.now, timeoutMs: 60_000, abandonAfterMs: 60_000 }));
}

const SHIRT = makeProduct({ id: 'zalando:shirt-1', storeId: 'zalando', source: 'crawl', category: 'top', imageUrl: 'https://img.zalando.test/shirt.jpg' });
const SAMPLE = makeProduct({ id: 'zalando:sample-1', storeId: 'zalando', source: 'sample', imageUrl: 'sample:tee:#1c1c1f' });

async function post(pieces: unknown, photo?: Uint8Array | null, extra: Record<string, string> = {}) {
  const form = new FormData();
  if (photo !== null) form.set('photo', new File([(photo ?? (await jpeg())) as BlobPart], 'me.jpg', { type: 'image/jpeg' }));
  form.set('pieces', typeof pieces === 'string' ? pieces : JSON.stringify(pieces));
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return POST(new Request('http://127.0.0.1/api/tryon/local/runs', { method: 'POST', body: form }));
}

const run = (id: string) => GET(new Request(`http://127.0.0.1/api/tryon/local/runs/${id}`), routeParams({ id }));

beforeEach(() => {
  status.current = { usable: true, untested: false, version: 'sd' };
  fetched.urls = [];
  upsertProducts(getContext().db, [SHIRT, SAMPLE]);
});

afterEach(() => useRunManager(undefined));

describe('POST /api/tryon/local/runs', () => {
  it('starts a run and downloads the product picture stored for that product only', async () => {
    useManager(writesImage);
    const response = await post([{ kind: 'product', id: SHIRT.id }], undefined, { url: 'http://169.254.169.254/latest' });
    expect(response.status).toBe(202);
    const { id } = (await response.json()) as { id: string };
    await vi.waitFor(async () => expect(((await (await run(id)).json()) as { status: string }).status).toBe('done'));
    expect(fetched.urls).toEqual([SHIRT.imageUrl]);

    const image = await IMAGE(new Request('http://127.0.0.1/x'), routeParams({ id }));
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(image.headers.get('cache-control')).toBe('private, no-store');
  });

  it('refuses sample products', async () => {
    useManager(writesImage);
    const response = await post([{ kind: 'product', id: SAMPLE.id }]);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: { message: string } }).error.message).toBe(REFUSAL_TEXT.sample);
  });

  it('refuses a photo that is not an image', async () => {
    useManager(writesImage);
    expect((await post([{ kind: 'product', id: SHIRT.id }], new TextEncoder().encode('<svg>'))).status).toBe(400);
  });

  it('refuses a missing photo, too many pieces and malformed ids', async () => {
    useManager(writesImage);
    expect((await post([{ kind: 'product', id: SHIRT.id }], null)).status).toBe(400);
    expect((await post(Array.from({ length: 14 }, () => ({ kind: 'product', id: SHIRT.id })))).status).toBe(400);
    expect((await post([{ kind: 'product', id: '../../etc/passwd' }])).status).toBe(400);
    expect((await post('not json')).status).toBe(400);
  });

  it('answers 404 for an unknown product or owned item', async () => {
    useManager(writesImage);
    expect((await post([{ kind: 'product', id: 'zalando:nope' }])).status).toBe(404);
    expect((await post([{ kind: 'owned', id: 'owned:nope' }])).status).toBe(404);
  });

  it('answers 503 with the reason when local try-on is not usable', async () => {
    useManager(writesImage);
    status.current = { usable: false, code: 'not-installed', message: 'Local try-on is not installed.' };
    const response = await post([{ kind: 'product', id: SHIRT.id }]);
    expect(response.status).toBe(503);
    expect(((await response.json()) as { error: { message: string } }).error.message).toBe('Local try-on is not installed.');
  });

  it('answers 409 while another run is going', async () => {
    useManager(hangs);
    const first = (await (await post([{ kind: 'product', id: SHIRT.id }])).json()) as { id: string };
    const second = await post([{ kind: 'product', id: SHIRT.id }]);
    expect(second.status).toBe(409);
    expect(((await second.json()) as { error: { code: string } }).error.code).toBe('busy');
    await DELETE(new Request('http://127.0.0.1/x', { method: 'DELETE' }), routeParams({ id: first.id }));
  });
});

describe('/api/tryon/local/runs/[id]', () => {
  it('stops a run', async () => {
    useManager(hangs);
    const { id } = (await (await post([{ kind: 'product', id: SHIRT.id }])).json()) as { id: string };
    const stopped = await DELETE(new Request('http://127.0.0.1/x', { method: 'DELETE' }), routeParams({ id }));
    expect(stopped.status).toBe(204);
    await vi.waitFor(async () => expect(((await (await run(id)).json()) as { status: string }).status).toBe('failed'));
  });

  it('refuses ids that are not run ids', async () => {
    useManager(writesImage);
    expect((await run('../../installed.json')).status).toBe(400);
    expect((await IMAGE(new Request('http://127.0.0.1/x'), routeParams({ id: '..' }))).status).toBe(400);
  });

  it('answers 404 for an unknown run', async () => {
    useManager(writesImage);
    expect((await run('0b6ea9a0-46b4-4e35-9e7a-2cbd3c43a6cb')).status).toBe(404);
  });
});
