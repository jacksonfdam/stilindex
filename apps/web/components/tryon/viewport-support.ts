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

/** Whether this browser can draw 3D. `makeCanvas` is injectable for tests. */
export function webglAvailable(makeCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')): boolean {
  try {
    const canvas = makeCanvas();
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
