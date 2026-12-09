import { CATEGORIES } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { assertAllowedUrl } from '../honest/allowlist';
import { toProductItems } from '../normalize';
import { lindexParser } from './lindex';
import { fixturePage, withoutScript } from './testing';

const URL_1 = 'https://www.lindex.com/se/dam/byxor';
const page = fixturePage('lindex-listing.html', URL_1);

describe('Lindex parser', () => {
  it('reads products from the page data, with the link and image the store itself shows', () => {
    const [first] = lindexParser.parseListing(page);
    expect(first).toMatchObject({
      title: 'Sample vida byxor',
      brand: 'Lindex',
      sku: '9000001-80',
      url: 'https://www.lindex.com/se/p/9000001-80-svart-sample-vida-byxor',
      priceSEK: 499,
      originalPriceSEK: null,
      imageUrl: 'https://i8.amplience.net/i/Lindex/9000001_80_PS_MF/svart-sample-vida-byxor?w=600&h=800&fmt=auto',
    });
  });

  it('skips a product with a price field it does not know, rather than showing the wrong price', () => {
    expect(lindexParser.parseListing(page).map((product) => product.title)).not.toContain('Sample nedsatt kjol');
  });

  it('skips a product without an image', () => {
    expect(lindexParser.parseListing(page).map((product) => product.title)).toEqual(['Sample vida byxor', 'Sample stickad tröja']);
  });

  it('returns nothing, without throwing, for a page it does not recognise', () => {
    expect(lindexParser.parseListing(fixturePage('lindex-listing.html', URL_1, withoutScript('__NUXT_DATA__')))).toEqual([]);
    expect(lindexParser.parseListing({ ...page, html: '' })).toEqual([]);
    expect(lindexParser.parseListing({ ...page, html: '<script id="__NUXT_DATA__">{"not":"a list"}</script>' })).toEqual([]);
    expect(lindexParser.parseListing({ ...page, html: '<script id="__NUXT_DATA__">[[0],[1]]</script>' })).toEqual([]);
  });

  it('follows no page addresses, because the store loads more products with a button', () => {
    expect(lindexParser.pageUrl(URL_1, 2, page)).toBeNull();
  });

  it('knows the women’s category pages, all on its own host, and has nothing for men', () => {
    for (const category of CATEGORIES) {
      expect(lindexParser.listingUrls('men', category)).toEqual([]);
      const urls = lindexParser.listingUrls('women', category);
      if (urls === 'discover') throw new Error('expected known pages');
      for (const url of urls) expect(() => assertAllowedUrl('lindex', url)).not.toThrow();
    }
    expect(lindexParser.listingUrls('women', 'bottom')).toContain('https://www.lindex.com/se/dam/byxor');
    expect(lindexParser.listingUrls('women', 'outerwear')).toContain('https://www.lindex.com/se/dam/ytterklader');
    expect(lindexParser.listingUrls('women', 'footwear')).toEqual([]);
    expect(lindexParser.inspection).toBe('inspected');
  });

  it('produces products that all pass normalisation', () => {
    const { items, dropped } = toProductItems(lindexParser.parseListing(page), {
      storeId: 'lindex', department: 'women', category: 'bottom', pageUrl: URL_1, fetchedAt: page.fetchedAt,
    });
    expect(dropped).toBe(0);
    expect(items.map((item) => [item.id, item.brand, item.priceSEK])).toEqual([
      ['lindex:9000001-80', 'Lindex', 499],
      ['lindex:9000002-6493', 'Lindex', 349],
    ]);
  });
});
