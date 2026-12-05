import { describe, expect, it } from 'vitest';
import { discountPercent, formatSEK, parseSEK } from './index';

describe('parseSEK', () => {
  it.each([
    ['1 299 kr', 1299],
    ['1 299 kr', 1299],
    ['1.299,00 kr', 1299],
    ['1299:-', 1299],
    ['499,50 kr', 499.5],
    ['Från 499 kr', 499],
    ['SEK 2 000', 2000],
    ['899', 899],
  ])('parses %s', (text, value) => {
    expect(parseSEK(text)).toBe(value);
  });

  it.each(['', 'kr', 'Slutsåld', '—'])('returns null for "%s"', (text) => {
    expect(parseSEK(text)).toBeNull();
  });

  it('never returns NaN', () => {
    expect(Number.isNaN(parseSEK('1..2,,3 kr') ?? 0)).toBe(false);
  });
});

describe('discountPercent', () => {
  it('computes whole-percent discounts', () => {
    expect(discountPercent(149.9, 249)).toBe(40);
  });

  it('is null without a higher original price', () => {
    expect(discountPercent(299, null)).toBeNull();
    expect(discountPercent(299, 299)).toBeNull();
    expect(discountPercent(299, 199)).toBeNull();
  });
});

describe('formatSEK', () => {
  it('formats with a thousands gap and kr', () => {
    expect(formatSEK(1299)).toMatch(/^1\s299 kr$/);
  });
});
