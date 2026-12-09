import { ApiError } from '@fal-ai/client';
import { describe, expect, it } from 'vitest';
import { createFalProvider, type FalLike } from './fal-provider';
import { TryOnError } from './provider';

interface Call {
  endpoint: string;
  input: Record<string, unknown>;
}

function fakeFal(answer: (call: Call) => unknown, uploads: Blob[] = []) {
  const calls: Call[] = [];
  const client: FalLike = {
    storage: {
      upload: async (blob) => {
        uploads.push(blob);
        return `https://v3.fal.media/files/upload-${uploads.length}.jpg`;
      },
    },
    subscribe: async (endpoint, options) => {
      if (options.abortSignal?.aborted) throw new DOMException('aborted', 'AbortError');
      const call = { endpoint, input: options.input as Record<string, unknown> };
      calls.push(call);
      const result = answer(call);
      if (result instanceof Error) throw result;
      return { data: result, requestId: 'r1' };
    },
    queue: { cancel: async () => {} },
  };
  return { client, calls, uploads };
}

const person = { kind: 'blob' as const, blob: new Blob(['person']), name: 'me.jpg' };
const pieces = [
  { image: { kind: 'url' as const, url: 'https://static.kappahl.com/a.jpg' }, category: 'bottom' as const, title: 'Regular jeans' },
  { image: { kind: 'url' as const, url: 'https://static.kappahl.com/b.jpg' }, category: 'top' as const, title: 'Linne' },
  { image: { kind: 'blob' as const, blob: new Blob(['boots']), name: 'boots.jpg' }, category: 'footwear' as const, title: 'My boots' },
];
const LOOK = 'fal-ai/bytedance/seedream/v4/edit';
const goodLook = { images: [{ url: 'https://v3.fal.media/files/result.png' }] };

describe('dressFullLook', () => {
  it('uploads the photos, keeps product links, and returns the dressed image', async () => {
    const { client, calls, uploads } = fakeFal(() => goodLook);
    const result = await createFalProvider(client).dressFullLook({ person, pieces, endpoint: LOOK });
    expect(result).toEqual({ imageUrl: 'https://v3.fal.media/files/result.png' });
    expect(uploads).toHaveLength(2);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.endpoint).toBe(LOOK);
    expect(calls[0]!.input).toMatchObject({
      image_urls: [
        'https://v3.fal.media/files/upload-1.jpg',
        'https://static.kappahl.com/b.jpg',
        'https://static.kappahl.com/a.jpg',
        'https://v3.fal.media/files/upload-2.jpg',
      ],
      num_images: 1,
      enable_safety_checker: true,
    });
    expect(String(calls[0]!.input.prompt)).toContain('Image 2 is the top');
  });

  it('refuses more images than the endpoint takes, before any call', async () => {
    const { client, calls } = fakeFal(() => goodLook);
    const many = Array.from({ length: 10 }, (_, n) => ({ image: { kind: 'url' as const, url: `https://x.example/${n}.jpg` }, category: 'top' as const, title: `t${n}` }));
    await expect(createFalProvider(client).dressFullLook({ person, pieces: many, endpoint: LOOK })).rejects.toMatchObject({ step: 'look', code: 'bad-answer' });
    expect(calls).toEqual([]);
  });

  it('refuses an endpoint that is not a full-look endpoint', async () => {
    const { client } = fakeFal(() => goodLook);
    await expect(createFalProvider(client).dressFullLook({ person, pieces, endpoint: 'fal-ai/flux/dev' })).rejects.toBeInstanceOf(TryOnError);
  });

  it.each([
    ['an invalid key', new ApiError({ message: 'Unauthorized', status: 401, body: {}, requestId: 'r' }), 'unauthorized', 'fal.ai did not accept the key.'],
    ['a forbidden key', new ApiError({ message: 'Forbidden', status: 403, body: {}, requestId: 'r' }), 'unauthorized', 'fal.ai did not accept the key.'],
    ['no credit', new ApiError({ message: 'Payment required', status: 402, body: { detail: 'Insufficient balance' }, requestId: 'r' }), 'no-credit', undefined],
    ['a balance message', new ApiError({ message: 'Exhausted balance', status: 400, body: { detail: 'User is locked. Reason: Exhausted balance.' }, requestId: 'r' }), 'no-credit', undefined],
    ['a locked account answered with 403', new ApiError({ message: 'Forbidden', status: 403, body: { detail: 'User is locked. Reason: Exhausted balance. Top up your balance at fal.ai/dashboard/billing.' }, requestId: 'r' }), 'no-credit', undefined],
    ['a safety rejection', new ApiError({ message: 'Unprocessable', status: 422, body: { detail: 'Image flagged by the safety checker' }, requestId: 'r' }), 'rejected', undefined],
    ['a network failure', new TypeError('Failed to fetch'), 'network', undefined],
  ])('reports %s', async (_label, error, code, message) => {
    const { client } = fakeFal(() => error);
    const failure = await createFalProvider(client).dressFullLook({ person, pieces, endpoint: LOOK }).catch((caught: unknown) => caught);
    expect(failure).toMatchObject({ step: 'look', code });
    if (message) expect((failure as Error).message).toBe(message);
  });

  it('names the piece whose image could not be fetched', async () => {
    const error = new ApiError({ message: 'Unprocessable', status: 422, body: { detail: [{ msg: 'Failed to download image from https://static.kappahl.com/a.jpg' }] }, requestId: 'r' });
    const { client } = fakeFal(() => error);
    await expect(createFalProvider(client).dressFullLook({ person, pieces, endpoint: LOOK })).rejects.toMatchObject({
      code: 'unreachable-image', pieceTitle: 'Regular jeans',
    });
  });

  it.each([
    [
      'the URL in a validation error',
      { detail: [{ loc: ['body', 'image_urls'], msg: 'Failed to download the file. Please check if the URL is accessible.', type: 'file_download_error', input: 'https://static.kappahl.com/a.jpg' }] },
      'Regular jeans',
    ],
    [
      'the position in a validation error',
      { detail: [{ loc: ['body', 'image_urls', 1], msg: 'Failed to download the file.', type: 'file_download_error' }] },
      'Linne',
    ],
    [
      'the uploaded picture of an owned piece',
      { detail: 'Could not load image https://v3.fal.media/files/upload-2.jpg' },
      'My boots',
    ],
  ])('names the piece from %s', async (_label, body, title) => {
    const error = new ApiError({ message: 'Unprocessable', status: 422, body, requestId: 'r' });
    const { client } = fakeFal(() => error);
    const failure = await createFalProvider(client).dressFullLook({ person, pieces, endpoint: LOOK }).catch((caught: unknown) => caught);
    expect(failure).toMatchObject({ code: 'unreachable-image', pieceTitle: title });
    expect((failure as Error).message).toContain(title);
  });

  it('reports a cancelled run, and an answer without an image', async () => {
    const controller = new AbortController();
    controller.abort();
    const { client } = fakeFal(() => goodLook);
    await expect(createFalProvider(client).dressFullLook({ person, pieces, endpoint: LOOK, signal: controller.signal })).rejects.toMatchObject({ code: 'timeout' });
    for (const answer of [{ images: [] }, { images: [{ url: 'http://insecure.example/a.png' }] }, null, 'nope']) {
      const fake = fakeFal(() => answer);
      await expect(createFalProvider(fake.client).dressFullLook({ person, pieces, endpoint: LOOK })).rejects.toMatchObject({ code: 'bad-answer' });
    }
  });

  it('reports an upload failure as the upload step', async () => {
    const client: FalLike = {
      storage: { upload: async () => { throw new ApiError({ message: 'Unauthorized', status: 401, body: {}, requestId: 'r' }); } },
      subscribe: async () => ({ data: goodLook, requestId: 'r' }),
      queue: { cancel: async () => {} },
    };
    await expect(createFalProvider(client).dressFullLook({ person, pieces, endpoint: LOOK })).rejects.toMatchObject({ step: 'upload', code: 'unauthorized' });
  });

  it('never repeats a key that appears in an error', async () => {
    const { client } = fakeFal(() => new Error('request with Key user-key-1234567890:abcdef failed'));
    const failure = (await createFalProvider(client).dressFullLook({ person, pieces, endpoint: LOOK }).catch((caught: unknown) => caught)) as Error;
    expect(failure.message).not.toContain('user-key-1234567890');
  });
});

/** A fal stand-in whose job is queued and then waits until the caller gives up. */
function slowFal() {
  const cancelled: { endpoint: string; requestId: string }[] = [];
  const client: FalLike = {
    storage: { upload: async () => 'https://v3.fal.media/files/upload.jpg' },
    subscribe: (endpoint, options) =>
      new Promise((_resolve, reject) => {
        options.onEnqueue?.(`req-${endpoint.length}`);
        options.abortSignal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }),
    queue: {
      cancel: async (endpoint, { requestId }) => {
        cancelled.push({ endpoint, requestId });
      },
    },
  };
  return { client, cancelled };
}

describe('stopping a run', () => {
  it('asks fal.ai to cancel the queued look', async () => {
    const { client, cancelled } = slowFal();
    const controller = new AbortController();
    const run = createFalProvider(client).dressFullLook({ person, pieces, endpoint: LOOK, signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    await expect(run).rejects.toMatchObject({ step: 'look', code: 'timeout' });
    expect(cancelled).toEqual([{ endpoint: LOOK, requestId: `req-${LOOK.length}` }]);
  });

  it('asks fal.ai to cancel the queued 3D model, and still reports the stop when cancelling fails', async () => {
    const { client, cancelled } = slowFal();
    client.queue = { cancel: async (endpoint, { requestId }) => { cancelled.push({ endpoint, requestId }); throw new Error('already running'); } };
    const controller = new AbortController();
    const run = createFalProvider(client).toModel({ image: { kind: 'url', url: 'https://v3.fal.media/files/result.png' }, signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    await expect(run).rejects.toMatchObject({ step: 'model', code: 'timeout' });
    expect(cancelled).toHaveLength(1);
  });
});

describe('toModel and costs', () => {
  it('uploads an image made on this computer before building the model', async () => {
    const uploads: Blob[] = [];
    const { client, calls } = fakeFal(() => ({ model_glb: { url: 'https://v3.fal.media/files/model.glb' } }), uploads);
    await createFalProvider(client).toModel({ image: { kind: 'blob', blob: new Blob(['look']), name: 'look.png' } });
    expect(uploads).toHaveLength(1);
    expect(calls[0]?.input.image_url).toBe('https://v3.fal.media/files/upload-1.jpg');
  });

  it('returns the GLB link', async () => {
    const { client, calls } = fakeFal(() => ({ model_glb: { url: 'https://v3.fal.media/files/model.glb' } }));
    expect(await createFalProvider(client).toModel({ image: { kind: 'url', url: 'https://v3.fal.media/files/result.png' } })).toEqual({ glbUrl: 'https://v3.fal.media/files/model.glb' });
    expect(calls[0]).toMatchObject({ endpoint: 'fal-ai/trellis-2', input: { image_url: 'https://v3.fal.media/files/result.png' } });
  });

  it('rejects a model answer without a GLB', async () => {
    const { client } = fakeFal(() => ({ model_mesh: { url: 'https://v3.fal.media/files/model.obj' } }));
    await expect(createFalProvider(client).toModel({ image: { kind: 'url', url: 'https://v3.fal.media/files/result.png' } })).rejects.toMatchObject({ step: 'model', code: 'bad-answer' });
  });

  it('estimates each step', () => {
    const provider = createFalProvider(fakeFal(() => null).client);
    expect(provider.estimateCostUSD('look', 'fal-ai/nano-banana-pro/edit')).toBe(0.15);
    expect(provider.estimateCostUSD('look')).toBe(0.03);
    expect(provider.estimateCostUSD('model')).toBe(0.3);
  });
});
