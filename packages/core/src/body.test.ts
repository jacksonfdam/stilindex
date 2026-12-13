import { describe, expect, it } from 'vitest';
import { BodyProfileSchema, EMPTY_BODY, StyleProfileInputSchema } from './index';

describe('BodyProfileSchema', () => {
  it('accepts a filled body', () => {
    const parsed = BodyProfileSchema.safeParse({ age: 34, heightCm: 182, weightKg: 78, proportions: 'long legs' });
    expect(parsed.success).toBe(true);
  });

  it('accepts an empty body (all optional)', () => {
    expect(BodyProfileSchema.safeParse(EMPTY_BODY).success).toBe(true);
    expect(EMPTY_BODY).toEqual({ age: null, heightCm: null, weightKg: null, proportions: '' });
  });

  it('rejects an out-of-range age', () => {
    expect(BodyProfileSchema.safeParse({ ...EMPTY_BODY, age: 7 }).success).toBe(false);
    expect(BodyProfileSchema.safeParse({ ...EMPTY_BODY, age: 200 }).success).toBe(false);
  });

  it('rejects over-long proportions', () => {
    expect(BodyProfileSchema.safeParse({ ...EMPTY_BODY, proportions: 'x'.repeat(501) }).success).toBe(false);
  });
});

describe('StyleProfileInputSchema no longer carries body', () => {
  it('parses without body fields and strips any that are passed', () => {
    const input = {
      name: 'Test',
      department: 'men' as const,
      trouserCuts: [],
      topFits: [],
      styleTags: [],
      palette: [],
      exclusions: [],
      budgetMinSEK: 0,
      budgetMaxSEK: 1000,
    };
    const parsed = StyleProfileInputSchema.parse(input);
    expect('age' in parsed).toBe(false);
    expect('heightCm' in parsed).toBe(false);
    expect('weightKg' in parsed).toBe(false);
    expect('proportions' in parsed).toBe(false);
  });
});
