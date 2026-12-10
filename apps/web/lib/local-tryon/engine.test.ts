import { describe, expect, it } from 'vitest';
import { selectedEngineId } from './engine';

describe('selectedEngineId', () => {
  it('defaults to the bundled sd-cli engine', () => {
    expect(selectedEngineId({})).toBe('sd-cli');
    expect(selectedEngineId({ STILINDEX_LOCAL_ENGINE: 'sd-cli' })).toBe('sd-cli');
    expect(selectedEngineId({ STILINDEX_LOCAL_ENGINE: 'something-else' })).toBe('sd-cli');
  });

  it('uses ComfyUI only when asked for', () => {
    expect(selectedEngineId({ STILINDEX_LOCAL_ENGINE: 'comfy' })).toBe('comfy');
  });
});
