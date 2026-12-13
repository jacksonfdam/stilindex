import { CATEGORIES } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { assertAllowedUrl } from '../honest/allowlist';
import { brothersParser } from './brothers';

describe('Brothers parser', () => {
  it('stays labelled not inspected', () => {
    expect(brothersParser.inspection).toBe('uninspected');
  });

  it('knows the men’s category pages on its own host', () => {
    expect(brothersParser.listingUrls('men', 'bottom')).toEqual([
      'https://www.brothers.se/klaeder/jeans',
      'https://www.brothers.se/klaeder/byxor',
    ]);
    for (const category of CATEGORIES) {
      const urls = brothersParser.listingUrls('men', category);
      expect(Array.isArray(urls) && urls.length).toBeGreaterThan(0);
      for (const url of urls as string[]) expect(assertAllowedUrl('brothers', url).host).toBe('www.brothers.se');
    }
  });

  it('has no women’s department, being a menswear store', () => {
    for (const category of CATEGORIES) expect(brothersParser.listingUrls('women', category)).toEqual([]);
  });
});
