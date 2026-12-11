import { ANALYSIS_PROMPT } from './prompt';

/** The vision model used unless STILINDEX_ANALYSIS_MODEL overrides it. */
export const DEFAULT_ANALYSIS_MODEL = 'llama3.2-vision';

export interface OllamaDeps {
  fetch?: typeof globalThis.fetch;
  /** Ollama's base URL; defaults to its localhost default. */
  baseUrl?: string;
  model?: string;
}

export interface Ollama {
  /** Runs the report prompt over one JPEG, given as base64, and returns the raw response text. */
  analyze(photoBase64: string, signal?: AbortSignal): Promise<string>;
  /** The names of the models installed in Ollama. */
  listModels(): Promise<string[]>;
}

export function resolveModel(deps: OllamaDeps = {}): string {
  return deps.model ?? process.env.STILINDEX_ANALYSIS_MODEL ?? DEFAULT_ANALYSIS_MODEL;
}

export function createOllama(deps: OllamaDeps = {}): Ollama {
  const fetcher = deps.fetch ?? globalThis.fetch;
  const baseUrl = (deps.baseUrl ?? 'http://127.0.0.1:11434').replace(/\/$/, '');
  const model = resolveModel(deps);

  return {
    async analyze(photoBase64, signal) {
      const response = await fetcher(`${baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, prompt: ANALYSIS_PROMPT, images: [photoBase64], format: 'json', stream: false }),
        signal,
      });
      if (!response.ok) throw new Error(`Ollama answered ${response.status}`);
      const body = (await response.json()) as { response?: unknown };
      if (typeof body.response !== 'string') throw new Error('Ollama returned no response text');
      return body.response;
    },

    async listModels() {
      const response = await fetcher(`${baseUrl}/api/tags`);
      if (!response.ok) throw new Error(`Ollama answered ${response.status}`);
      const body = (await response.json()) as { models?: { name?: unknown }[] };
      return (body.models ?? []).map((m) => m.name).filter((name): name is string => typeof name === 'string');
    },
  };
}
