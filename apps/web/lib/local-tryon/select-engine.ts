import { selectedEngineId, type LocalEngine } from './engine';
import { realSdCliEngine } from './sd-cli-engine';

const holder = globalThis as typeof globalThis & { __stilindexEngine?: LocalEngine };

/**
 * The one local engine this process uses, chosen by STILINDEX_LOCAL_ENGINE.
 * Kept on globalThis so the status route and the run manager share it.
 */
export function realLocalEngine(): LocalEngine {
  if (!holder.__stilindexEngine) {
    // ComfyUI is added in a later step; until then the bundled sd-cli engine is the only one wired.
    holder.__stilindexEngine = selectedEngineId() === 'sd-cli' ? realSdCliEngine() : realSdCliEngine();
  }
  return holder.__stilindexEngine;
}

/** Replaces the process engine, for tests. */
export function useLocalEngine(engine: LocalEngine | undefined): void {
  holder.__stilindexEngine = engine;
}
