import { realComfyEngine } from './comfy-engine';
import { selectedEngineId, type LocalEngine } from './engine';
import { realSdCliEngine } from './sd-cli-engine';

const holder = globalThis as typeof globalThis & { __stilindexEngine?: LocalEngine };

/**
 * The one local engine this process uses, chosen by STILINDEX_LOCAL_ENGINE:
 * a local ComfyUI server by default, or the bundled stable-diffusion.cpp
 * build when set to `sd-cli`. Kept on globalThis so the status route and the
 * run manager share it.
 */
export function realLocalEngine(): LocalEngine {
  if (!holder.__stilindexEngine) {
    holder.__stilindexEngine = selectedEngineId() === 'sd-cli' ? realSdCliEngine() : realComfyEngine();
  }
  return holder.__stilindexEngine;
}

/** Replaces the process engine, for tests. */
export function useLocalEngine(engine: LocalEngine | undefined): void {
  holder.__stilindexEngine = engine;
}
