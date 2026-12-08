import { CATEGORIES } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { lindexParser } from './lindex';

describe('Lindex parser', () => {
  it('has nothing to crawl for men, because Lindex sells no menswear', () => {
    for (const category of CATEGORIES) expect(lindexParser.listingUrls('men', category)).toEqual([]);
  });

  it('still finds the women’s category pages from the home page, and says it was not inspected', () => {
    for (const category of CATEGORIES) expect(lindexParser.listingUrls('women', category)).toBe('discover');
    expect(lindexParser.inspection).toBe('uninspected');
  });
});
