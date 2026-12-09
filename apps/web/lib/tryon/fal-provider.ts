import { ApiError } from '@fal-ai/client';
import { DEFAULT_LOOK_ENDPOINT, MODEL_ENDPOINT, lookEndpoint } from './endpoints';
import { buildLookPrompt, orderPieces } from './prompt';
import { TryOnError, type ImageRef, type TryOnProvider, type TryOnStep } from './provider';

/** The part of `@fal-ai/client` the studio uses, so tests can stand in for it. */
export interface FalLike {
  storage: { upload(blob: Blob): Promise<string> };
  subscribe(
    endpoint: string,
    options: { input: unknown; abortSignal?: AbortSignal; onEnqueue?: (requestId: string) => void },
  ): Promise<{ data: unknown; requestId: string }>;
  queue: { cancel(endpoint: string, options: { requestId: string }): Promise<void> };
}

const isHttps = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

/** Everything an error says, flattened to text, for matching known failure reasons. */
function errorText(error: unknown): string {
  const parts: string[] = [];
  if (error instanceof Error) parts.push(error.message);
  if (error instanceof ApiError) parts.push(JSON.stringify(error.body ?? ''));
  return parts.join(' ');
}

/** Removes anything that looks like a key from text shown to the user. */
const redact = (text: string): string => text.replace(/Key\s+\S+/gi, 'Key [hidden]').slice(0, 300);

/** A piece as it was sent: the address fal.ai was given for its picture, and its title. */
interface SentPiece {
  url: string;
  title: string;
}

/** The `image_urls` position named by a validation error's `loc`, such as `["body", "image_urls", 2]`. */
function failedImageIndex(error: unknown): number | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const detail = (error.body as { detail?: unknown } | null)?.detail;
  if (!Array.isArray(detail)) return undefined;
  for (const entry of detail) {
    const loc = (entry as { loc?: unknown } | null)?.loc;
    if (Array.isArray(loc) && loc.includes('image_urls') && typeof loc[loc.length - 1] === 'number') return loc[loc.length - 1] as number;
  }
  return undefined;
}

function toTryOnError(step: TryOnStep, error: unknown, sent: SentPiece[] = []): TryOnError {
  if (error instanceof TryOnError) return error;
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new TryOnError(step, 'timeout', 'The request was cancelled or took too long.');
  }
  const text = errorText(error);
  const status = error instanceof ApiError ? error.status : null;

  // fal answers a locked account (no balance) with 403, so the balance text is checked before the status.
  if (status === 402 || /balance|credit|payment|billing/i.test(text)) {
    return new TryOnError(step, 'no-credit', 'Your fal.ai account has no credit left. Add credit on fal.ai and try again.');
  }
  if (status === 401 || status === 403) return new TryOnError(step, 'unauthorized', 'fal.ai did not accept the key.');
  if (/safety|nsfw|content polic|flagged|moderat/i.test(text)) {
    return new TryOnError(step, 'rejected', 'fal.ai refused the images under its content rules. Try another photo.');
  }
  if (
    /file_download_error/i.test(text) ||
    /(?:download|fetch|retriev|load)\w*\s+(?:the\s+)?(?:image|file|url)\s*(?:from\s+)?https:\/\//i.test(text) ||
    /(?:could not|failed to|unable to)\s+(?:download|fetch|retrieve|load)\s+(?:the\s+)?(?:input\s+)?(?:image|file|url)/i.test(text)
  ) {
    // The piece is found by its address anywhere in the answer, or by its position in `image_urls` (0 is the person).
    const piece = sent.find((candidate) => text.includes(candidate.url)) ?? sent[(failedImageIndex(error) ?? 0) - 1];
    return new TryOnError(
      step,
      'unreachable-image',
      piece ? `fal.ai could not fetch the picture of ${piece.title}. The store may not allow it.` : 'fal.ai could not fetch one of the pictures.',
      piece?.title,
    );
  }
  if (error instanceof ApiError && error.timeoutType) return new TryOnError(step, 'timeout', 'fal.ai took too long to answer.');
  if (error instanceof ApiError) return new TryOnError(step, 'network', `fal.ai answered with an error (${error.status}): ${redact(error.message)}`);
  return new TryOnError(step, 'network', `The request to fal.ai failed: ${redact(text || 'unknown error')}`);
}

/** The fal.ai implementation of a try-on provider. */
export function createFalProvider(client: FalLike): TryOnProvider {
  const resolve = async (image: ImageRef, signal?: AbortSignal): Promise<string> => {
    if (image.kind === 'url') return image.url;
    if (signal?.aborted) throw toTryOnError('upload', new DOMException('aborted', 'AbortError'));
    try {
      return await client.storage.upload(image.blob);
    } catch (error) {
      throw toTryOnError('upload', error);
    }
  };

  /**
   * Runs a queued job. Stopping only ends the waiting on this side, so a
   * stopped job is also cancelled on fal.ai, as far as fal.ai still allows it
   * (a job that has already started may still be charged).
   */
  const run = async (endpoint: string, input: unknown, signal?: AbortSignal) => {
    let requestId: string | undefined;
    try {
      return await client.subscribe(endpoint, { input, abortSignal: signal, onEnqueue: (id) => (requestId = id) });
    } catch (error) {
      if (signal?.aborted && requestId) void client.queue.cancel(endpoint, { requestId }).catch(() => {});
      throw error;
    }
  };

  return {
    id: 'fal',

    async dressFullLook({ person, pieces, endpoint, signal }) {
      const settings = lookEndpoint(endpoint);
      if (!settings) throw new TryOnError('look', 'bad-answer', 'That image model is not one the studio can use.');
      const ordered = orderPieces(pieces);
      if (ordered.length + 1 > settings.maxInputImages) {
        throw new TryOnError('look', 'bad-answer', `${settings.label} takes at most ${settings.maxInputImages - 1} pieces at once.`);
      }

      const personUrl = await resolve(person, signal);
      const pieceUrls: string[] = [];
      for (const piece of ordered) pieceUrls.push(await resolve(piece.image, signal));

      let data: unknown;
      try {
        ({ data } = await run(
          endpoint,
          { prompt: buildLookPrompt(ordered), image_urls: [personUrl, ...pieceUrls], num_images: 1, enable_safety_checker: true },
          signal,
        ));
      } catch (error) {
        throw toTryOnError('look', error, ordered.map((piece, index) => ({ url: pieceUrls[index]!, title: piece.title })));
      }

      const url = (data as { images?: { url?: unknown }[] } | null)?.images?.[0]?.url;
      if (!isHttps(url)) throw new TryOnError('look', 'bad-answer', 'fal.ai answered without an image.');
      return { imageUrl: url };
    },

    async toModel({ image, signal }) {
      const imageUrl = await resolve(image, signal);
      let data: unknown;
      try {
        ({ data } = await run(MODEL_ENDPOINT.id, { image_url: imageUrl }, signal));
      } catch (error) {
        throw toTryOnError('model', error);
      }
      const url = (data as { model_glb?: { url?: unknown } } | null)?.model_glb?.url;
      if (!isHttps(url)) throw new TryOnError('model', 'bad-answer', 'fal.ai answered without a 3D model.');
      return { glbUrl: url };
    },

    estimateCostUSD(step, endpoint = DEFAULT_LOOK_ENDPOINT) {
      return step === 'model' ? MODEL_ENDPOINT.priceUSD : (lookEndpoint(endpoint)?.pricePerImageUSD ?? 0);
    },
  };
}
