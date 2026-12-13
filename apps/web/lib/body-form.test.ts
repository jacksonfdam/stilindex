import { EMPTY_BODY } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { bodyToValues, validateBody } from './body-form';

const empty = bodyToValues(EMPTY_BODY);

describe('validateBody', () => {
  it('round-trips an empty body', () => {
    expect(validateBody(empty)).toEqual({ ok: true, data: EMPTY_BODY });
  });

  it('treats empty measurements as not given, and checks their range when given', () => {
    expect(validateBody({ age: '', heightCm: '', weightKg: '', proportions: '' })).toMatchObject({
      ok: true,
      data: { age: null, heightCm: null, weightKg: null, proportions: '' },
    });
    expect(validateBody({ age: '34', heightCm: '182', weightKg: '78', proportions: 'long legs' })).toMatchObject({
      ok: true,
      data: { age: 34, heightCm: 182, weightKg: 78, proportions: 'long legs' },
    });
    const young = validateBody({ ...empty, age: '7' });
    expect(young.ok).toBe(false);
    if (!young.ok) expect(young.errors.age).toBeDefined();
  });

  it('round-trips a filled body back to form text', () => {
    expect(bodyToValues({ age: 45, heightCm: 187, weightKg: 100, proportions: 'broad' })).toEqual({
      age: '45',
      heightCm: '187',
      weightKg: '100',
      proportions: 'broad',
    });
  });
});
