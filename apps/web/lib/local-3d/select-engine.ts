import type { Local3dEngine } from './engine';

const holder = globalThis as typeof globalThis & { __stilindexEngine3d?: Local3dEngine };

/** Which local 3D backend to drive. `STILINDEX_LOCAL_3D_ENGINE=hunyuan` picks Hunyuan3D; anything else is Modly. */
function chosen(): 'modly' | 'hunyuan' {
  return process.env.STILINDEX_LOCAL_3D_ENGINE === 'hunyuan' ? 'hunyuan' : 'modly';
}

/** The real engine for the configured backend. Each backend module is imported only when chosen. */
async function loadReal(): Promise<Local3dEngine> {
  return chosen() === 'hunyuan'
    ? (await import('./hunyuan-engine')).realHunyuanEngine()
    : (await import('./modly-engine')).realModlyEngine();
}

/**
 * The one local 3D engine this process uses: Modly by default, or the user's
 * Hunyuan3D-2.1 install when `STILINDEX_LOCAL_3D_ENGINE=hunyuan`. Kept on
 * globalThis so the status route and the run manager share it; the backend
 * module is imported lazily so this module loads without either, and the env is
 * re-read on each call so the choice can change without a code change.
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
