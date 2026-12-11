import { createOllama, resolveModel, type Ollama } from './ollama';

/** Whether local photo analysis can run now, and if not, why. */
export type AnalysisStatus = { available: true; model: string } | { available: false; reason: 'ollama-down' | 'model-missing' };

let cached: AnalysisStatus | null = null;

/** Forgets a remembered "available" answer (tests, or after the shopper installs the model). */
export function resetAnalysisStatusCache(): void {
  cached = null;
}

/** True when an installed model name is the wanted model, with or without a `:tag`. */
const hasModel = (installed: string[], model: string): boolean =>
  installed.some((name) => name === model || name.split(':')[0] === model);

/**
 * Whether the local vision model is reachable. An "available" answer is
 * remembered for the process; a negative one is not, because the shopper may
 * start Ollama or pull the model and reload.
 */
export async function analysisStatus(deps: { ollama?: Ollama; model?: string } = {}): Promise<AnalysisStatus> {
  if (cached) return cached;
  const model = deps.model ?? resolveModel();
  const ollama = deps.ollama ?? createOllama({ model });

  let installed: string[];
  try {
    installed = await ollama.listModels();
  } catch {
    return { available: false, reason: 'ollama-down' };
  }
  if (!hasModel(installed, model)) return { available: false, reason: 'model-missing' };

  cached = { available: true, model };
  return cached;
}
