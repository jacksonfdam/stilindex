import { describe, expect, it } from 'vitest';
import { ComfyError, createComfyClient } from './comfy-client';

interface Call {
  url: string;
  init?: RequestInit;
}

/** A fetch stand-in driven by a route table; records every call. */
function fakeFetch(routes: Record<string, (call: Call) => Response | Promise<Response>>) {
  const calls: Call[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const call = { url, init };
    calls.push(call);
    const path = new URL(url).pathname + new URL(url).search;
    const route = routes[path] ?? routes[new URL(url).pathname];
    if (!route) throw new Error(`no route for ${path}`);
    return route(call);
  }) as typeof fetch;
  return { fetcher, calls };
}

const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

const client = (routes: Parameters<typeof fakeFetch>[0]) => {
  const { fetcher, calls } = fakeFetch(routes);
  return { api: createComfyClient({ baseUrl: 'http://127.0.0.1:8188/', fetch: fetcher }), calls };
};

describe('ComfyUI client', () => {
  it('reads the server version from system_stats', async () => {
    const { api } = client({ '/system_stats': () => jsonResponse({ system: { comfyui_version: '0.3.40' } }) });
    expect(await api.systemStats()).toEqual({ version: '0.3.40' });
  });

  it('throws unreachable when the server is down', async () => {
    const { api } = client({
      '/system_stats': () => {
        throw new TypeError('ECONNREFUSED');
      },
    });
    await expect(api.systemStats()).rejects.toMatchObject({ code: 'unreachable' });
  });

  it('lists a loader node’s model options', async () => {
    const { api } = client({
      '/object_info/UnetLoaderGGUF': () =>
        jsonResponse({ UnetLoaderGGUF: { input: { required: { unet_name: [['flux2-klein-4b-Q8_0.gguf', 'other.gguf'], {}] } } } }),
    });
    expect(await api.modelsFor('UnetLoaderGGUF', 'unet_name')).toEqual(['flux2-klein-4b-Q8_0.gguf', 'other.gguf']);
  });

  it('uploads an image as multipart and returns where it landed', async () => {
    const { api, calls } = client({ '/upload/image': () => jsonResponse({ name: 'person.png', subfolder: '', type: 'input' }) });
    const result = await api.uploadImage('person.png', new Uint8Array([1, 2, 3]));
    expect(result).toEqual({ filename: 'person.png', subfolder: '', type: 'input' });
    expect(calls[0]?.init?.method).toBe('POST');
    expect(calls[0]?.init?.body).toBeInstanceOf(FormData);
    expect((calls[0]?.init?.body as FormData).get('image')).toBeInstanceOf(Blob);
  });

  it('queues a prompt with the client id and returns its id', async () => {
    const { api, calls } = client({ '/prompt': () => jsonResponse({ prompt_id: 'abc-123' }) });
    expect(await api.queuePrompt({ a: 1 }, 'client-9')).toEqual({ promptId: 'abc-123' });
    const sent = JSON.parse(String(calls[0]?.init?.body)) as { prompt: unknown; client_id: string };
    expect(sent).toEqual({ prompt: { a: 1 }, client_id: 'client-9' });
  });

  it('reports a rejected workflow as a bad answer', async () => {
    const { api } = client({ '/prompt': () => jsonResponse({ node_errors: { '3': 'bad' } }) });
    await expect(api.queuePrompt({}, 'c')).rejects.toMatchObject({ code: 'bad-answer' });
  });

  it('returns null history while the run is not in it yet', async () => {
    const { api } = client({ '/history/p1': () => jsonResponse({}) });
    expect(await api.history('p1')).toBeNull();
  });

  it('collects the output images from history', async () => {
    const { api } = client({
      '/history/p1': () => jsonResponse({ p1: { status: { completed: true }, outputs: { '9': { images: [{ filename: 'out.png', subfolder: '', type: 'output' }] } } } }),
    });
    expect(await api.history('p1')).toEqual({ completed: true, images: [{ filename: 'out.png', subfolder: '', type: 'output' }] });
  });

  it('fetches a finished image by filename, subfolder and type', async () => {
    const { api, calls } = client({ '/view': () => new Response(new Uint8Array([9, 8, 7]), { status: 200 }) });
    const bytes = await api.view({ filename: 'out.png', subfolder: 'sub', type: 'output' });
    expect(Array.from(bytes)).toEqual([9, 8, 7]);
    expect(calls[0]?.url).toContain('filename=out.png');
    expect(calls[0]?.url).toContain('subfolder=sub');
    expect(calls[0]?.url).toContain('type=output');
  });

  it('maps an HTTP error status to an http error', async () => {
    const { api } = client({ '/system_stats': () => new Response('nope', { status: 500 }) });
    await expect(api.systemStats()).rejects.toBeInstanceOf(ComfyError);
    await expect(api.systemStats()).rejects.toMatchObject({ code: 'http' });
  });
});
