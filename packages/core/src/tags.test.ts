import { describe, expect, it } from 'vitest';
import { deriveCategory, deriveTags } from './index';

describe('deriveTags', () => {
  it('reads Swedish fit and colour words', () => {
    const tags = deriveTags('Vida jeans svart');
    expect(tags.fitTags).toContain('wide-leg');
    expect(tags.colorTags).toEqual(['black']);
  });

  it('prefers the longest colour keyword', () => {
    expect(deriveTags('Mörkgrå oversized hoodie').colorTags).toEqual(['dark grey']);
    expect(deriveTags('Dark grey tee').colorTags).toEqual(['dark grey']);
  });

  it('is case-insensitive and ignores substrings', () => {
    expect(deriveTags('BAGGY CARGO').fitTags).toEqual(['baggy']);
    expect(deriveTags('Blackberry print').colorTags).toEqual([]);
  });

  it('reads hyphenated style words once', () => {
    expect(deriveTags('Post-punk leather jacket').styleTags).toEqual(['post-punk']);
  });
});

describe('deriveCategory', () => {
  it.each([
    ['Vida jeans', 'bottom'],
    ['Kängor chunky', 'footwear'],
    ['Hoodie', 'top'],
    ['Bomberjacka', 'outerwear'],
    ['Väska i nylon', 'accessory'],
    ['Oversized T-shirt', 'top'],
  ])('categorises %s', (text, category) => {
    expect(deriveCategory(text)).toBe(category);
  });

  it('returns null for a non-garment', () => {
    expect(deriveCategory('Presentkort')).toBeNull();
  });

  it('does not match short keywords inside longer words', () => {
    expect(deriveCategory('Laptop sleeve')).toBeNull();
  });
});

describe('deriveCategory by head word', () => {
  it.each([
    ['Cargo jacket', 'outerwear'],
    ['Boot cut jeans', 'bottom'],
    ['Kappa T-shirt', 'top'],
    ['Jeans med bälte', 'bottom'],
    ['Väska i nylon', 'accessory'],
    ['Skjortjacka', 'outerwear'],
    ['Hoodie with zip', 'top'],
  ])('categorises %s', (text, category) => {
    expect(deriveCategory(text)).toBe(category);
  });
});
