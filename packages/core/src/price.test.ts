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

describe('parseSEK on real store text', () => {
  it.each([
    ['-20% 399 kr', 399],
    ['2 för 300 kr', 300],
    ['3-pack strumpor 99 kr', 99],
    ['499,95 SEK', 499.95],
    ['SEK 1 299', 1299],
    ['299,00 kr.', 299],
    ['Pris 599 kr.', 599],
    ['Ursprungspris: 599 kr.', 599],
  ])('reads the amount next to the currency in "%s"', (text, value) => {
    expect(parseSEK(text)).toBe(value);
  });

  it('takes the first currency amount when a text holds two', () => {
    expect(parseSEK('Ord. pris 599 kr 399 kr')).toBe(599);
  });

  it('still reads a lone number', () => {
    expect(parseSEK('899')).toBe(899);
    expect(parseSEK(' 1 299 ')).toBe(1299);
  });

  it('returns null for a percentage or a count with no price', () => {
    expect(parseSEK('-20%')).toBeNull();
    expect(parseSEK('3-pack')).toBeNull();
    expect(parseSEK('2 kragar')).toBeNull();
  });
});
