import { describe, expect, it, vi } from 'vitest';
import { ComfyError, createComfyClient, type ComfyFileRef } from './comfy-client';

/** A fetch stub that answers a map of path suffix -> response. */
function stubFetch(routes: Record<string, { ok?: boolean; status?: number; json?: unknown; body?: Uint8Array }>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const key = Object.keys(routes).find((path) => url.includes(path));
    if (!key) throw new Error(`unexpected fetch ${url}`);
    const route = routes[key];
    return {
      ok: route.ok ?? true,
      status: route.status ?? 200,
      json: async () => route.json,
      arrayBuffer: async () => (route.body ?? new Uint8Array()).buffer,
    } as Response;
  }) as typeof fetch;
}

describe('comfy-client for local 3D', () => {
  it('reads the ComfyUI version from system stats', async () => {
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: stubFetch({ '/system_stats': { json: { system: { comfyui_version: '0.3.1' } } } }) });
    expect(await client.systemStats()).toEqual({ version: '0.3.1' });
  });

  it('throws unreachable when the server does not answer', async () => {
    const badFetch = (async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: badFetch });
    await expect(client.systemStats()).rejects.toMatchObject({ code: 'unreachable' });
  });

  it('throws http on a non-ok answer', async () => {
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: stubFetch({ '/system_stats': { ok: false, status: 500 } }) });
    await expect(client.systemStats()).rejects.toBeInstanceOf(ComfyError);
  });

  it('lists the models a loader node offers', async () => {
    const client = createComfyClient({
      baseUrl: 'http://x:8188',
      fetch: stubFetch({ '/object_info/TrellisLoader': { json: { TrellisLoader: { input: { required: { model: [['trellis2-4b.safetensors', 'other.ckpt'], {}] } } } } } }),
    });
    expect(await client.modelsFor('TrellisLoader', 'model')).toEqual(['trellis2-4b.safetensors', 'other.ckpt']);
  });

  it('returns an empty model list when the node is absent', async () => {
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: stubFetch({ '/object_info/Missing': { json: {} } }) });
    expect(await client.modelsFor('Missing', 'model')).toEqual([]);
  });

  it('queues a prompt and returns its id', async () => {
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: stubFetch({ '/prompt': { json: { prompt_id: 'p1' } } }) });
    expect(await client.queuePrompt({}, 'c1')).toEqual({ promptId: 'p1' });
  });

  it('rejects a prompt ComfyUI would not accept', async () => {
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: stubFetch({ '/prompt': { json: { error: 'bad' } } }) });
    await expect(client.queuePrompt({}, 'c1')).rejects.toMatchObject({ code: 'bad-answer' });
  });

  it('gathers every output file ref, including a .glb under a non-image key', async () => {
    const glb: ComfyFileRef = { filename: 'out.glb', subfolder: '3d', type: 'output' };
    const client = createComfyClient({
      baseUrl: 'http://x:8188',
      fetch: stubFetch({
        '/history/p1': { json: { p1: { status: { completed: true }, outputs: { '9': { result: [glb] }, '3': { images: [{ filename: 'prev.png', subfolder: '', type: 'temp' }] } } } } },
      }),
    });
    const history = await client.history('p1');
    expect(history?.completed).toBe(true);
    expect(history?.files).toContainEqual(glb);
  });

  it('returns null while the run is still queued', async () => {
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: stubFetch({ '/history/p2': { json: {} } }) });
    expect(await client.history('p2')).toBeNull();
  });

  it('fetches a file as bytes', async () => {
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: stubFetch({ '/view': { body: new Uint8Array([1, 2, 3]) } }) });
    expect(await client.view({ filename: 'out.glb', subfolder: '3d', type: 'output' })).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('swallows errors when interrupting', async () => {
    const downFetch = vi.fn(async () => {
      throw new Error('down');
    }) as unknown as typeof fetch;
    const client = createComfyClient({ baseUrl: 'http://x:8188', fetch: downFetch });
    await expect(client.interrupt()).resolves.toBeUndefined();
  });
});
