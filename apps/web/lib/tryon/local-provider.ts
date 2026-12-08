import type { PlannedPiece } from './eligibility';
import { TryOnError, type TryOnErrorCode } from './provider';

/** What `/api/tryon/local/runs/<id>` answers. */
type RunAnswer =
  | { id: string; status: 'running'; note: string }
  | { id: string; status: 'done'; seed: number }
  | { id: string; status: 'failed'; code: TryOnErrorCode; message: string; pieceTitle?: string };

interface LocalDeps {
  fetch?: typeof fetch;
  pollMs?: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

/**
 * Try-on on this computer, through the app's own server. It takes the
 * studio's plan rather than pictures: products travel as ids, and the server
 * finds their pictures itself.
 */
export interface LocalProvider {
  id: 'local';
  dressFromPlan(input: { person: Blob; pieces: PlannedPiece[]; signal?: AbortSignal; onNote?: (note: string) => void }): Promise<{ imageUrl: string }>;
  estimateCostUSD(step: 'look'): number;
}

const RUNS = '/api/tryon/local/runs';

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

const stopped = () => new TryOnError('look', 'timeout', 'The run was stopped.');

async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: unknown } };
    return typeof body.error?.message === 'string' ? body.error.message : fallback;
  } catch {
    return fallback;
  }
}

export function createLocalProvider(deps: LocalDeps = {}): LocalProvider {
  const fetcher: typeof fetch = deps.fetch ?? ((input, init) => fetch(input, init));
  const pollMs = deps.pollMs ?? 2_000;
  const sleep = deps.sleep ?? defaultSleep;

  const request = async (url: string, init?: RequestInit): Promise<Response> => {
    try {
      return await fetcher(url, init);
    } catch {
      throw new TryOnError('look', 'network', 'STILINDEX on this computer did not answer. Is it still running?');
    }
  };

  return {
    id: 'local',

    async dressFromPlan({ person, pieces, signal, onNote }) {
      const form = new FormData();
      form.set('photo', person, 'me.jpg');
      form.set('pieces', JSON.stringify(pieces.map((piece) => ({ kind: piece.image.kind, id: piece.image.id }))));

      const started = await request(RUNS, { method: 'POST', body: form });
      if (started.status === 409) throw new TryOnError('look', 'busy', await errorMessage(started, 'Another try-on is running on this computer.'));
      if (started.status === 503) throw new TryOnError('look', 'local-missing', await errorMessage(started, 'Local try-on is not available.'));
      if (!started.ok) throw new TryOnError('look', 'bad-answer', await errorMessage(started, `The run could not start (${started.status}).`));
      const { id } = (await started.json()) as { id: string };

      const stop = async () => {
        await request(`${RUNS}/${id}`, { method: 'DELETE' }).catch(() => undefined);
        return stopped();
      };

      for (;;) {
        if (signal?.aborted) throw await stop();
        await sleep(pollMs, signal);
        if (signal?.aborted) throw await stop();
        const polled = await request(`${RUNS}/${id}`);
        if (!polled.ok) throw new TryOnError('look', 'bad-answer', 'The run on this computer was lost. Try again.');
        const state = (await polled.json()) as RunAnswer;
        if (signal?.aborted) throw await stop();
        if (state.status === 'done') return { imageUrl: `${RUNS}/${id}/image` };
        if (state.status === 'failed') throw new TryOnError('look', state.code, state.message, state.pieceTitle);
        onNote?.(state.note);
      }
    },

    estimateCostUSD: () => 0,
  };
}
