import type { LocalEngine } from './engine';
import { realSdCliEngine } from './sd-cli-engine';

const holder = globalThis as typeof globalThis & { __stilindexEngine?: LocalEngine };

/**
 * The one local engine this process uses: the pinned stable-diffusion.cpp
 * build. Kept on globalThis so the status route and the run manager share it.
 */
export function realLocalEngine(): LocalEngine {
  if (!holder.__stilindexEngine) {
    holder.__stilindexEngine = realSdCliEngine();
  }
  return holder.__stilindexEngine;
}

/** Replaces the process engine, for tests. */
export function useLocalEngine(engine: LocalEngine | undefined): void {
  holder.__stilindexEngine = engine;
}
