import { describe, expect, it } from 'vitest';
import { LIGHTING_PRESETS, createWebglCheck, lightingPreset, viewerContent, webglAvailable } from './viewport-support';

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

  it('releases the context it made to check', () => {
    let released = 0;
    const context = { getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext: () => { released += 1; } } : null) };
    expect(webglAvailable(canvasWith(() => context))).toBe(true);
    expect(released).toBe(1);
  });
});

describe('createWebglCheck', () => {
  it('checks once, however often it is asked', () => {
    let canvases = 0;
    const check = createWebglCheck(() => {
      canvases += 1;
      return { getContext: () => ({}) } as unknown as HTMLCanvasElement;
    });
    for (let call = 0; call < 20; call += 1) expect(check()).toBe(true);
    expect(canvases).toBe(1);
  });
});

describe('viewerContent', () => {
  it('shows the stand-in figure before there is a model', () => {
    expect(viewerContent(null, null)).toBe('mannequin');
    expect(viewerContent(null, 'https://x.test/old.glb')).toBe('mannequin');
  });

  it('shows the failure only for the model that failed', () => {
    expect(viewerContent('https://x.test/a.glb', 'https://x.test/a.glb')).toBe('failed');
    expect(viewerContent('https://x.test/b.glb', 'https://x.test/a.glb')).toBe('model');
    expect(viewerContent('https://x.test/b.glb', null)).toBe('model');
  });
});
