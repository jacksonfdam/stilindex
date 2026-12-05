import { describe, expect, it } from 'vitest';
import { LIGHTING_PRESETS, lightingPreset, webglAvailable } from './viewport-support';

describe('lighting presets', () => {
  it('has the three named presets, each with at least one light that gives light', () => {
    expect(LIGHTING_PRESETS.map((preset) => preset.id)).toEqual(['studio', 'soft', 'dramatic']);
    for (const preset of LIGHTING_PRESETS) {
      const setup = lightingPreset(preset.id);
      expect(setup.lights.length).toBeGreaterThan(0);
      expect(setup.lights.every((light) => light.intensity > 0)).toBe(true);
      expect(setup.ambient).toBeGreaterThanOrEqual(0);
    }
  });

  it('falls back to studio for an unknown name', () => {
    expect(lightingPreset('neon' as never)).toEqual(lightingPreset('studio'));
  });
});

describe('webglAvailable', () => {
  const canvasWith = (getContext: () => unknown) => () => ({ getContext }) as unknown as HTMLCanvasElement;

  it('is true when a WebGL context can be made', () => {
    expect(webglAvailable(canvasWith(() => ({})))).toBe(true);
  });

  it('is false when no context comes back, or asking throws', () => {
    expect(webglAvailable(canvasWith(() => null))).toBe(false);
    expect(webglAvailable(canvasWith(() => { throw new Error('blocked'); }))).toBe(false);
    expect(webglAvailable(() => { throw new Error('no document'); })).toBe(false);
  });
});
