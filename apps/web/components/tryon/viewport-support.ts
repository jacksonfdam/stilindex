/** Pure helpers for the 3D viewport, kept apart so they can be tested without WebGL. */

export type LightingId = 'studio' | 'soft' | 'dramatic';

export interface LightSetup {
  ambient: number;
  lights: { position: [number, number, number]; intensity: number; color: string }[];
}

export const LIGHTING_PRESETS: readonly { id: LightingId; label: string }[] = [
  { id: 'studio', label: 'Studio' },
  { id: 'soft', label: 'Soft' },
  { id: 'dramatic', label: 'Dramatic' },
];

/**
 * Light rigs built from plain lights in the scene. Environment maps would
 * look richer but are downloaded from a CDN; these work offline.
 */
const SETUPS: Record<LightingId, LightSetup> = {
  studio: {
    ambient: 0.5,
    lights: [
      { position: [3, 4, 3], intensity: 2.2, color: '#ffffff' },
      { position: [-3, 3, 2], intensity: 1.2, color: '#f2f4ff' },
      { position: [0, 3, -4], intensity: 1.0, color: '#ffffff' },
    ],
  },
  soft: {
    ambient: 1.1,
    lights: [
      { position: [2, 5, 4], intensity: 0.9, color: '#fff6ea' },
      { position: [-2, 4, 3], intensity: 0.7, color: '#eef3ff' },
    ],
  },
  dramatic: {
    ambient: 0.12,
    lights: [
      { position: [4, 3, 1], intensity: 3.2, color: '#ffffff' },
      { position: [-3, 2, -3], intensity: 0.8, color: '#9fb4ff' },
    ],
  },
};

export function lightingPreset(id: LightingId): LightSetup {
  return SETUPS[id] ?? SETUPS.studio;
}

type MakeCanvas = () => HTMLCanvasElement;
const browserCanvas: MakeCanvas = () => document.createElement('canvas');

/**
 * Whether this browser can draw 3D. The context made to find out is released
 * at once: browsers keep only a handful alive, and a leaked one can push out
 * the viewer's own. `makeCanvas` is injectable for tests.
 */
export function webglAvailable(makeCanvas: MakeCanvas = browserCanvas): boolean {
  try {
    const canvas = makeCanvas();
    const context = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!context) return false;
    context.getExtension?.('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** A WebGL check that runs once and then repeats its answer, so rendering never makes new contexts. */
export function createWebglCheck(makeCanvas: MakeCanvas = browserCanvas): () => boolean {
  let answer: boolean | undefined;
  return () => (answer ??= webglAvailable(makeCanvas));
}

/** What the 3D stage shows: the failure belongs to the model that failed, not to the next one. */
export function viewerContent(glbUrl: string | null, failedUrl: string | null): 'mannequin' | 'model' | 'failed' {
  if (!glbUrl) return 'mannequin';
  return glbUrl === failedUrl ? 'failed' : 'model';
}
