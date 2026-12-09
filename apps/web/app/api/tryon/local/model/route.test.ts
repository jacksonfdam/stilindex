import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Local3dStatus } from '@/lib/local-3d/status';
import type { Model3dRunManager, Model3dRunState } from '@/lib/local-3d/runs';
import { useModel3dRunManager } from '@/lib/local-3d/runs';
import { GET as STATUS } from './status/route';
import { POST } from './route';

const status = vi.hoisted(() => ({ current: { usable: true } as Local3dStatus }));
const fetched = vi.hoisted(() => ({ urls: [] as string[] }));

const catalog = vi.hoisted(() => ({
  items: [
    { id: 'ginatricot:306778592', category: 'top', imageUrl: 'https://cdn.example.com/sweater.jpg' },
    { id: 'ginatricot:shoe-1', category: 'footwear', imageUrl: 'https://cdn.example.com/shoe.jpg' },
  ] as Array<{ id: string; category: string; imageUrl: string }>,
}));

vi.mock('@/lib/local-3d/status', () => ({ local3dStatus: async () => status.current }));
vi.mock('@/lib/server/request', () => ({ loadContext: async () => ({ catalog: catalog.items }) }));
vi.mock('@/lib/local-tryon/fetch-image', async (original) => ({
  ...(await original<typeof import('@/lib/local-tryon/fetch-image')>()),
  fetchStoreImage: async (url: string) => {
    fetched.urls.push(url);
    return { bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]), type: 'image/png' as const };
  },
}));

function fakeManager(start: Model3dRunManager['start']): Model3dRunManager {
  return {
    start,
    get: () => null,
    cancel: () => false,
    glbPath: () => null,
    sweep: () => undefined,
  };
}

const started = (id: string): Model3dRunState => ({ id, status: 'running', note: 'preparing the build' });

function postBody(body: unknown) {
  return POST(
    new Request('http://127.0.0.1/api/tryon/local/model', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

function post(imageUrl: unknown) {
  return postBody({ imageUrl });
}

beforeEach(() => {
  status.current = { usable: true };
  fetched.urls = [];
  useModel3dRunManager(fakeManager(() => started('11111111-1111-4111-8111-111111111111')));
});

afterEach(() => useModel3dRunManager(undefined));

describe('POST /api/tryon/local/model', () => {
  it('starts a build from a fal.ai look image', async () => {
    const response = await post('https://v3.fal.media/files/look.png');
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ id: '11111111-1111-4111-8111-111111111111' });
    expect(fetched.urls).toEqual(['https://v3.fal.media/files/look.png']);
  });

  it('answers 503 when local 3D is not usable', async () => {
    status.current = { usable: false, code: 'offline', message: 'Start Modly, then reload.' };
    const response = await post('https://v3.fal.media/files/look.png');
    expect(response.status).toBe(503);
  });

  it('answers 409 when a build is already running', async () => {
    useModel3dRunManager(fakeManager(() => ({ busy: 'other' })));
    expect((await post('https://v3.fal.media/files/look.png')).status).toBe(409);
  });

  it('refuses an imageUrl that is neither a local look nor a fal.ai host', async () => {
    expect((await post('https://evil.example.com/look.png')).status).toBe(400);
  });

  it('builds a top as a garment, segmenting the upper band from the product picture', async () => {
    let seen: { image: Uint8Array; segment?: string } | null = null;
    useModel3dRunManager(
      fakeManager((input) => {
        seen = input;
        return started('22222222-2222-4222-8222-222222222222');
      }),
    );
    const response = await postBody({ pieceId: 'ginatricot:306778592' });
    expect(response.status).toBe(202);
    expect(fetched.urls).toEqual(['https://cdn.example.com/sweater.jpg']);
    expect(seen!.segment).toBe('upper');
  });

  it('builds footwear without segmentation', async () => {
    let seen: { image: Uint8Array; segment?: string } | null = null;
    useModel3dRunManager(
      fakeManager((input) => {
        seen = input;
        return started('33333333-3333-4333-8333-333333333333');
      }),
    );
    await postBody({ pieceId: 'ginatricot:shoe-1' });
    expect(seen!.segment).toBeUndefined();
  });

  it('answers 404 for a pieceId that is not in the catalogue', async () => {
    expect((await postBody({ pieceId: 'ginatricot:nope' })).status).toBe(404);
  });
});

describe('GET /api/tryon/local/model/status', () => {
  it('answers with the engine status', async () => {
    status.current = { usable: false, code: 'missing', message: 'Set STILINDEX_MODLY_DIR to your Modly checkout.' };
    const response = await STATUS(new Request('http://127.0.0.1/api/tryon/local/model/status'));
    expect(await response.json()).toMatchObject({ usable: false, code: 'missing' });
  });
});
