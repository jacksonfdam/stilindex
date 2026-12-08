/**
 * A small client for a local ComfyUI server's HTTP API. It speaks only the
 * handful of endpoints a try-on run needs: upload an image, queue a prompt,
 * read the history, fetch the finished image, and interrupt a run. The base
 * URL points at the user's own machine; nothing here reaches the internet.
 */

export type ComfyErrorCode = 'unreachable' | 'http' | 'bad-answer';

export class ComfyError extends Error {
  constructor(
    readonly code: ComfyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ComfyError';
  }
}

/** Where ComfyUI put an uploaded or generated image. */
export interface ComfyImageRef {
  filename: string;
  subfolder: string;
  type: string;
}

export interface ComfyHistory {
  completed: boolean;
  /** Images produced per output node. */
  images: ComfyImageRef[];
}

export interface ComfyClient {
  /** The server's version, or null when it does not report one. Throws `unreachable` when the server is down. */
  systemStats(): Promise<{ version: string | null }>;
  /** The model filenames a given loader node offers, for checking the try-on model is present. */
  modelsFor(nodeClass: string, inputName: string): Promise<string[]>;
  uploadImage(filename: string, bytes: Uint8Array, signal?: AbortSignal): Promise<ComfyImageRef>;
  queuePrompt(graph: unknown, clientId: string, signal?: AbortSignal): Promise<{ promptId: string }>;
  /** The run's outputs, or null while it is still queued or running. */
  history(promptId: string): Promise<ComfyHistory | null>;
  view(ref: ComfyImageRef, signal?: AbortSignal): Promise<Uint8Array>;
  interrupt(): Promise<void>;
}

interface ClientDeps {
  baseUrl: string;
  fetch?: typeof fetch;
}

const trimSlash = (url: string) => url.replace(/\/+$/, '');

export function createComfyClient(deps: ClientDeps): ComfyClient {
  const base = trimSlash(deps.baseUrl);
  const fetcher: typeof fetch = deps.fetch ?? ((input, init) => fetch(input, init));

  const call = async (path: string, init?: RequestInit): Promise<Response> => {
    let response: Response;
    try {
      response = await fetcher(`${base}${path}`, init);
    } catch {
      throw new ComfyError('unreachable', `ComfyUI did not answer at ${base}. Is it running?`);
    }
    if (!response.ok) throw new ComfyError('http', `ComfyUI answered ${response.status} for ${path}.`);
    return response;
  };

  const json = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const response = await call(path, init);
    try {
      return (await response.json()) as T;
    } catch {
      throw new ComfyError('bad-answer', `ComfyUI sent an answer for ${path} that could not be read.`);
    }
  };

  return {
    async systemStats() {
      const body = await json<{ system?: { comfyui_version?: string }; comfyui_version?: string }>('/system_stats');
      return { version: body.system?.comfyui_version ?? body.comfyui_version ?? null };
    },

    async modelsFor(nodeClass, inputName) {
      const body = await json<Record<string, { input?: { required?: Record<string, unknown>; optional?: Record<string, unknown> } }>>(
        `/object_info/${encodeURIComponent(nodeClass)}`,
      );
      const node = body[nodeClass]?.input;
      const spec = node?.required?.[inputName] ?? node?.optional?.[inputName];
      // A combo input is declared as `[["a.safetensors", "b.gguf"], {...}]`.
      const options = Array.isArray(spec) ? spec[0] : undefined;
      return Array.isArray(options) ? options.filter((value): value is string => typeof value === 'string') : [];
    },

    async uploadImage(filename, bytes, signal) {
      const form = new FormData();
      form.set('image', new Blob([bytes as BlobPart], { type: 'image/png' }), filename);
      form.set('overwrite', 'true');
      // ComfyUI answers an upload with `name`, but names a generated image `filename`; accept either.
      const body = await json<{ name?: string; filename?: string; subfolder?: string; type?: string }>('/upload/image', { method: 'POST', body: form, signal });
      const landed = body.name ?? body.filename;
      if (!landed) throw new ComfyError('bad-answer', 'ComfyUI did not say where the upload landed.');
      return { filename: landed, subfolder: body.subfolder ?? '', type: body.type ?? 'input' };
    },

    async queuePrompt(graph, clientId, signal) {
      const body = await json<{ prompt_id?: string; error?: unknown; node_errors?: Record<string, unknown> }>('/prompt', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: graph, client_id: clientId }),
        signal,
      });
      if (!body.prompt_id) throw new ComfyError('bad-answer', 'ComfyUI rejected the try-on workflow.');
      return { promptId: body.prompt_id };
    },

    async history(promptId) {
      const body = await json<Record<string, { status?: { completed?: boolean }; outputs?: Record<string, { images?: ComfyImageRef[] }> }>>(
        `/history/${encodeURIComponent(promptId)}`,
      );
      const entry = body[promptId];
      if (!entry) return null;
      const images: ComfyImageRef[] = [];
      for (const output of Object.values(entry.outputs ?? {})) {
        for (const image of output.images ?? []) images.push(image);
      }
      return { completed: entry.status?.completed ?? images.length > 0, images };
    },

    async view(ref, signal) {
      const query = new URLSearchParams({ filename: ref.filename, subfolder: ref.subfolder, type: ref.type });
      const response = await call(`/view?${query.toString()}`, { signal });
      return new Uint8Array(await response.arrayBuffer());
    },

    async interrupt() {
      await call('/interrupt', { method: 'POST' }).catch(() => undefined);
    },
  };
}
