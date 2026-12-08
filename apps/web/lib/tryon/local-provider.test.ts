import { describe, expect, it } from 'vitest';
import type { PlannedPiece } from './eligibility';
import { createLocalProvider } from './local-provider';
import { TryOnError } from './provider';

const RUN = '0b6ea9a0-46b4-4e35-9e7a-2cbd3c43a6cb';
const pieces: PlannedPiece[] = [
  { category: 'top', title: 'Linen shirt', image: { kind: 'product', id: 'zalando:shirt-1', url: 'https://img.zalando.test/shirt.jpg' } },
  { category: 'footwear', title: 'My boots', image: { kind: 'owned', id: 'owned:boots' } },
];

/** A server stand-in: answers each request from a queue and records what it was sent. */
function server(answers: (Response | (() => Response))[]) {
  const requests: { url: string; method: string; body: unknown }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), method: init?.method ?? 'GET', body: init?.body });
    const next = answers.shift();
    if (!next) throw new Error(`unexpected request ${String(input)}`);
    return typeof next === 'function' ? next() : next;
  }) as typeof fetch;
  return { fetcher, requests };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const provider = (fetcher: typeof fetch) => createLocalProvider({ fetch: fetcher, sleep: async () => {} });

describe('local provider', () => {
  it('sends ids only, polls until done and returns the local image address', async () => {
    const { fetcher, requests } = server([
      json({ id: RUN }, 202),
      json({ id: RUN, status: 'running', note: 'dressing the photo on this computer' }),
      json({ id: RUN, status: 'done', seed: 1 }),
    ]);
    const notes: string[] = [];
    const result = await provider(fetcher).dressFromPlan({ person: new Blob(['photo']), pieces, onNote: (note) => notes.push(note) });
    expect(result).toEqual({ imageUrl: `/api/tryon/local/runs/${RUN}/image` });
    expect(requests[0]).toMatchObject({ url: '/api/tryon/local/runs', method: 'POST' });
    const form = requests[0]!.body as FormData;
    expect(JSON.parse(String(form.get('pieces')))).toEqual([
      { kind: 'product', id: 'zalando:shirt-1' },
      { kind: 'owned', id: 'owned:boots' },
    ]);
    expect(form.get('photo')).toBeInstanceOf(Blob);
    expect(notes).toContain('dressing the photo on this computer');
  });

  it('turns a failed run into the same error the studio shows for fal.ai', async () => {
    const { fetcher } = server([
      json({ id: RUN }, 202),
      json({ id: RUN, status: 'failed', code: 'unreachable-image', message: 'The store did not let this computer download the picture of Linen shirt.', pieceTitle: 'Linen shirt' }),
    ]);
    const error = await provider(fetcher).dressFromPlan({ person: new Blob(['photo']), pieces }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TryOnError);
    expect(error).toMatchObject({ step: 'look', code: 'unreachable-image', pieceTitle: 'Linen shirt' });
  });

  it('stops the run on this computer when the studio stops', async () => {
    const controller = new AbortController();
    const { fetcher, requests } = server([
      json({ id: RUN }, 202),
      () => {
        controller.abort();
        return json({ id: RUN, status: 'running', note: 'x' });
      },
      new Response(null, { status: 204 }),
    ]);
    const error = await provider(fetcher).dressFromPlan({ person: new Blob(['photo']), pieces, signal: controller.signal }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: 'timeout', message: 'The run was stopped.' });
    expect(requests.at(-1)).toMatchObject({ url: `/api/tryon/local/runs/${RUN}`, method: 'DELETE' });
  });

  it('reports a busy computer and an unusable install', async () => {
    const busy = server([json({ error: { code: 'busy', message: 'Another try-on is running on this computer.' } }, 409)]);
    await expect(provider(busy.fetcher).dressFromPlan({ person: new Blob(['p']), pieces })).rejects.toMatchObject({ code: 'busy' });
    const missing = server([json({ error: { code: 'local_unavailable', message: 'Local try-on is not installed.' } }, 503)]);
    await expect(provider(missing.fetcher).dressFromPlan({ person: new Blob(['p']), pieces })).rejects.toMatchObject({
      code: 'local-missing',
      message: 'Local try-on is not installed.',
    });
  });

  it('costs nothing', () => {
    expect(provider(server([]).fetcher).estimateCostUSD('look')).toBe(0);
  });
});
