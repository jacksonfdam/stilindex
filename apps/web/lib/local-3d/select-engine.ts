import type { Local3dEngine } from './engine';

const holder = globalThis as typeof globalThis & { __stilindexEngine3d?: Local3dEngine };

/**
 * The one local 3D engine this process uses, chosen by STILINDEX_LOCAL_3D_ENGINE:
 * the user's own Modly install by default, or TRELLIS.2 in the user's ComfyUI
 * when set to `comfy`. Kept on globalThis so the status route and the run manager
 * share it. The backend module is imported lazily on first use so this module
 * loads without it and avoids an engine/select-engine load cycle.
 */
export function realLocal3dEngine(): Local3dEngine {
  if (!holder.__stilindexEngine3d) {
    const comfy = (process.env.STILINDEX_LOCAL_3D_ENGINE || 'modly').toLowerCase() === 'comfy';
    holder.__stilindexEngine3d = comfy
      ? {
          status: async () => (await import('./comfy-trellis-engine')).realComfyTrellisEngine().status(),
          generate: async (input) => (await import('./comfy-trellis-engine')).realComfyTrellisEngine().generate(input),
        }
      : {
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
