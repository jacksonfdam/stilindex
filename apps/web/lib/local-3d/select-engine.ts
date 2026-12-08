import type { Local3dEngine } from './engine';

const holder = globalThis as typeof globalThis & { __stilindexEngine3d?: Local3dEngine };

/**
 * Which local 3D backend to drive. `STILINDEX_LOCAL_3D_ENGINE=hunyuan` picks
 * Hunyuan3D; `comfy` picks TRELLIS.2 in the user's ComfyUI; anything else is Modly.
 */
function chosen(): 'modly' | 'hunyuan' | 'comfy' {
  const env = (process.env.STILINDEX_LOCAL_3D_ENGINE || 'modly').toLowerCase();
  if (env === 'hunyuan') return 'hunyuan';
  if (env === 'comfy') return 'comfy';
  return 'modly';
}

/** The real engine for the configured backend. Each backend module is imported only when chosen. */
async function loadReal(): Promise<Local3dEngine> {
  switch (chosen()) {
    case 'hunyuan':
      return (await import('./hunyuan-engine')).realHunyuanEngine();
    case 'comfy':
      return (await import('./comfy-trellis-engine')).realComfyTrellisEngine();
    default:
      return (await import('./modly-engine')).realModlyEngine();
  }
}

/**
 * The one local 3D engine this process uses, chosen by STILINDEX_LOCAL_3D_ENGINE:
 * the user's own Modly install by default, the user's Hunyuan3D-2.1 install when
 * set to `hunyuan`, or TRELLIS.2 in the user's ComfyUI when set to `comfy`. Kept
 * on globalThis so the status route and the run manager share it; the backend
 * module is imported lazily so this module loads without any of them, and the env
 * is re-read on each call so the choice can change without a code change.
 */
export function realLocal3dEngine(): Local3dEngine {
  if (!holder.__stilindexEngine3d) {
    holder.__stilindexEngine3d = {
      status: async () => (await loadReal()).status(),
      generate: async (input) => (await loadReal()).generate(input),
    };
  }
  return holder.__stilindexEngine3d;
}

/** Replaces the process engine, for tests. */
export function useLocal3dEngine(engine: Local3dEngine | undefined): void {
  holder.__stilindexEngine3d = engine;
}
