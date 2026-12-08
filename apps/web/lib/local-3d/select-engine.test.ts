import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { realLocal3dEngine, useLocal3dEngine } from './select-engine';

/**
 * The selector is tested by behaviour, not mocks: with no ComfyUI running the
 * ComfyUI engine reports `offline`, while Modly with no checkout reports
 * `missing`. The status code tells which engine was chosen.
 */
describe('realLocal3dEngine selection', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    useLocal3dEngine(undefined);
  });
  afterEach(() => {
    process.env = { ...saved };
    useLocal3dEngine(undefined);
  });

  it('uses the ComfyUI TRELLIS engine when STILINDEX_LOCAL_3D_ENGINE=comfy', async () => {
    process.env.STILINDEX_LOCAL_3D_ENGINE = 'comfy';
    process.env.STILINDEX_COMFY_URL = 'http://127.0.0.1:1';
    expect(await realLocal3dEngine().status()).toMatchObject({ code: 'offline' });
  });

  it('defaults to Modly when the variable is unset', async () => {
    delete process.env.STILINDEX_LOCAL_3D_ENGINE;
    delete process.env.STILINDEX_MODLY_DIR;
    expect(await realLocal3dEngine().status()).toMatchObject({ code: 'missing' });
  });
});
