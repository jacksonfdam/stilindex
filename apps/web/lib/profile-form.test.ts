import { DEFAULT_PROFILE } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { profileToValues, validateProfile } from './profile-form';

const values = profileToValues(DEFAULT_PROFILE);

describe('validateProfile', () => {
  it('round-trips a valid profile', () => {
    expect(validateProfile(values)).toEqual({ ok: true, data: DEFAULT_PROFILE });
  });

  it('accepts a budget typed with a thousands gap', () => {
    const result = validateProfile({ ...values, budgetMinSEK: '2 000', budgetMaxSEK: '4 500' });
    expect(result).toMatchObject({ ok: true, data: { budgetMinSEK: 2000, budgetMaxSEK: 4500 } });
  });

  it.each(['abc', '-5', '', '12.5', '1e3'])('rejects the budget "%s" with a plain message', (text) => {
    const result = validateProfile({ ...values, budgetMaxSEK: text });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.budgetMaxSEK).toBe('Enter a whole number of kronor, 0 or more.');
  });

  it('rejects a minimum above the maximum', () => {
    const result = validateProfile({ ...values, budgetMinSEK: '5000', budgetMaxSEK: '4000' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.budgetMinSEK).toBe('Minimum cannot be higher than maximum.');
  });

  it('requires a name', () => {
    const result = validateProfile({ ...values, name: '   ' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.name).toBeDefined();
  });

  it('treats empty optional measurements as not given, and checks their range when given', () => {
    expect(validateProfile({ ...values, age: '', heightCm: '', weightKg: '' })).toMatchObject({
      ok: true,
      data: { age: null, heightCm: null, weightKg: null },
    });
    expect(validateProfile({ ...values, age: '34', heightCm: '182', weightKg: '78' })).toMatchObject({
      ok: true,
      data: { age: 34, heightCm: 182, weightKg: 78 },
    });
    const young = validateProfile({ ...values, age: '7' });
    expect(young.ok).toBe(false);
    if (!young.ok) expect(young.errors.age).toBeDefined();
  });

  it('reports every field at fault at once', () => {
    const result = validateProfile({ ...values, name: '', budgetMaxSEK: 'x', age: '500' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(['age', 'budgetMaxSEK', 'name']);
  });
});
