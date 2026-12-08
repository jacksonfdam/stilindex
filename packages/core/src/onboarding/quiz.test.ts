import { describe, expect, it } from 'vitest';
import { StyleProfileInputSchema } from '../index';
import { quizAnswersToProfileInput, suggestProfileName, type QuizAnswers } from './quiz';

const base: QuizAnswers = {
  department: 'men',
  styleTags: ['techwear'],
  palette: ['black'],
  topFits: ['boxy'],
  trouserCuts: ['wide-leg'],
  exclusions: ['skinny jeans'],
  budgetMinSEK: 1000,
  budgetMaxSEK: 3000,
};

describe('quizAnswersToProfileInput', () => {
  it('maps answers to a schema-valid profile', () => {
    const profile = quizAnswersToProfileInput(base);
    expect(StyleProfileInputSchema.safeParse(profile).success).toBe(true);
    expect(profile.department).toBe('men');
    expect(profile.palette).toEqual(['black']);
    expect(profile.proportions).toBe('');
    expect(profile.age).toBeNull();
    expect(profile.heightCm).toBeNull();
    expect(profile.weightKg).toBeNull();
  });

  it('tolerates empty selections', () => {
    const profile = quizAnswersToProfileInput({
      department: 'women',
      styleTags: [],
      palette: [],
      topFits: [],
      trouserCuts: [],
      exclusions: [],
      budgetMinSEK: 0,
      budgetMaxSEK: 5000,
    });
    expect(StyleProfileInputSchema.safeParse(profile).success).toBe(true);
  });

  it('orders an inverted budget', () => {
    const profile = quizAnswersToProfileInput({ ...base, budgetMinSEK: 4000, budgetMaxSEK: 1000 });
    expect(profile.budgetMinSEK).toBe(1000);
    expect(profile.budgetMaxSEK).toBe(4000);
  });

  it('rounds a fractional budget to whole kronor', () => {
    const profile = quizAnswersToProfileInput({ ...base, budgetMinSEK: 500.5, budgetMaxSEK: 3000.9 });
    expect(profile.budgetMinSEK).toBe(501);
    expect(profile.budgetMaxSEK).toBe(3001);
    expect(StyleProfileInputSchema.safeParse(profile).success).toBe(true);
  });

  it('uses a given name, trimmed and clamped', () => {
    const profile = quizAnswersToProfileInput({ ...base, name: '  My Look  ' });
    expect(profile.name).toBe('My Look');
  });

  it('falls back to a suggested name when none is given', () => {
    const profile = quizAnswersToProfileInput({ ...base, styleTags: ['techwear', 'minimalist'] });
    expect(profile.name).toBe('Techwear minimalist');
  });
});

describe('suggestProfileName', () => {
  it('capitalises and joins the first two style tags', () => {
    expect(suggestProfileName(['techwear', 'minimalist'])).toBe('Techwear minimalist');
  });

  it('falls back when there are no tags', () => {
    expect(suggestProfileName([])).toBe('My style');
  });
});
