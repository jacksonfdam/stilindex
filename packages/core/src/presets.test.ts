import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, PRESET_PROFILES } from './defaults';
import { StyleProfileInputSchema } from './schema';

describe('PRESET_PROFILES', () => {
  it('ships fifteen ready-made profiles', () => {
    expect(PRESET_PROFILES).toHaveLength(15);
  });

  it('starts with the dark streetwear default so first-run behaviour is unchanged', () => {
    expect(PRESET_PROFILES[0]).toEqual(DEFAULT_PROFILE);
  });

  it('is valid profile input, each with a unique name', () => {
    for (const preset of PRESET_PROFILES) {
      expect(StyleProfileInputSchema.parse(preset)).toEqual(preset);
    }
    const names = PRESET_PROFILES.map((preset) => preset.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('covers both men and women', () => {
    const departments = new Set(PRESET_PROFILES.map((preset) => preset.department));
    expect(departments.has('men')).toBe(true);
    expect(departments.has('women')).toBe(true);
  });
});
