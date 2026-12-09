import { describe, expect, it } from 'vitest';
import { createLocalProvider } from './local-provider';
import { TryOnError } from './provider';

type Reply = { status: number; body: unknown };

/** A fetch stand-in driven by a scripted list of replies, in call order. */
function scriptedFetch(replies: Reply[]): { fetch: typeof globalThis.fetch; calls: { url: string; method: string }[] } {
  const calls: { url: string; method: string }[] = [];
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), method: init?.method ?? 'GET' });
    const reply = replies.shift();
    if (!reply) throw new Error(`no scripted reply for ${String(input)}`);
    return { ok: reply.status < 400, status: reply.status, json: async () => reply.body } as Response;
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const provider = (replies: Reply[]) => {
  const { fetch, calls } = scriptedFetch(replies);
  return { provider: createLocalProvider({ fetch, pollMs: 0, sleep: async () => undefined }), calls };
};

describe('buildModelFromLook', () => {
  it('starts a build and returns the local glb url when it finishes', async () => {
    const { provider: local } = provider([
      { status: 202, body: { id: 'abc' } },
      { status: 200, body: { id: 'abc', status: 'done' } },
    ]);
    const result = await local.buildModelFromLook({ imageUrl: 'https://v3.fal.media/x.png' });
    expect(result).toEqual({ glbUrl: '/api/tryon/local/model/abc/glb' });
  });

  it('reports a failed build with its code and message', async () => {
    const { provider: local } = provider([
      { status: 202, body: { id: 'abc' } },
      { status: 200, body: { id: 'abc', status: 'failed', code: 'local-memory', message: 'out of memory' } },
    ]);
    await expect(local.buildModelFromLook({ imageUrl: 'https://v3.fal.media/x.png' })).rejects.toMatchObject({
      step: 'model',
      code: 'local-memory',
    });
  });

  it('reports a busy computer when another build is running', async () => {
    const { provider: local } = provider([{ status: 409, body: { error: { message: 'busy' } } }]);
    await expect(local.buildModelFromLook({ imageUrl: 'https://v3.fal.media/x.png' })).rejects.toMatchObject({
      code: 'busy',
    });
  });
});

describe('estimateCostUSD', () => {
  it('is free for the model step', () => {
    const { provider: local } = provider([]);
    expect(local.estimateCostUSD('model')).toBe(0);
    expect(TryOnError).toBeDefined();
  });
});
