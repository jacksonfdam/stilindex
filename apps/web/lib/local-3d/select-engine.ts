import type { Local3dEngine } from './engine';

const holder = globalThis as typeof globalThis & { __stilindexEngine3d?: Local3dEngine };

/**
 * The one local 3D engine this process uses: the user's Modly install. Kept on
 * globalThis so the status route and the run manager share it. `modly-engine`
 * is imported lazily on first use so this module loads without it and avoids an
 * engine/select-engine load cycle.
 */
export function realLocal3dEngine(): Local3dEngine {
  if (!holder.__stilindexEngine3d) {
    holder.__stilindexEngine3d = {
      status: async () => (await import('./modly-engine')).realModlyEngine().status(),
      generate: async (input) => (await import('./modly-engine')).realModlyEngine().generate(input),
    };
  }
  return holder.__stilindexEngine3d;
}

/** Replaces the process engine, for tests. */
export function useLocal3dEngine(engine: Local3dEngine | undefined): void {
  holder.__stilindexEngine3d = engine;
}
