import { CATEGORIES } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { assertAllowedUrl } from '../honest/allowlist';
import { toProductItems } from '../normalize';
import { hmParser } from './hm';
import { fixturePage, withoutScript } from './testing';

const URL_1 = 'https://www2.hm.com/sv_se/herr/produkter/jeans.html';
const page = fixturePage('hm-listing.html', URL_1);

describe('H&M parser', () => {
  it('reads products from the page data', () => {
    const products = hmParser.parseListing(page);
    expect(products).toHaveLength(4);
    expect(products[0]).toMatchObject({
      title: 'Sample Regular Jeans', brand: 'H&M', sku: '900000001', url: '/sv_se/productpage.900000001.html',
      priceSEK: 299, originalPriceSEK: null, imageUrl: 'https://image.hm.com/assets/sample/1.jpg', sizes: ['S'], inStock: true,
    });
  });

  it('puts a reduced price and its original the right way round', () => {
    expect(hmParser.parseListing(page)[1]).toMatchObject({ title: 'Sample Loose Jeans', priceSEK: 249, originalPriceSEK: 399 });
  });

  it('marks a product with no size in stock as sold out', () => {
    expect(hmParser.parseListing(page)[2]).toMatchObject({ title: 'Sample Wide Trousers', inStock: false, sizes: [] });
  });

  it('falls back to structured data when the page data is gone', () => {
    const products = hmParser.parseListing(fixturePage('hm-listing.html', URL_1, withoutScript('__NEXT_DATA__')));
    expect(products.map((p) => [p.title, p.priceSEK])).toEqual([
      ['Sample Regular Jeans', 299], ['Sample Loose Jeans', 249], ['Sample Wide Trousers', 349], ['Sample Cargo Trousers', 449],
    ]);
  });

  it('returns nothing, without throwing, for a page it does not recognise', () => {
    const bare = fixturePage('hm-listing.html', URL_1, (html) => withoutScript('product-list-carousel-schema')(withoutScript('__NEXT_DATA__')(html)));
    expect(hmParser.parseListing(bare)).toEqual([]);
    expect(hmParser.parseListing({ ...page, html: '' })).toEqual([]);
    expect(hmParser.parseListing({ ...page, html: '<script id="__NEXT_DATA__">{"props":{"pageProps":{"plpProps":"changed"}}}</script>' })).toEqual([]);
  });

  it('pages with a page parameter', () => {
    expect(hmParser.pageUrl(URL_1, 2, page)).toBe(`${URL_1}?page=2`);
    expect(hmParser.pageUrl(`${URL_1}?page=2`, 3, page)).toBe(`${URL_1}?page=3`);
  });

  it('knows the men’s category pages, all on its own host, and discovers the women’s', () => {
    for (const category of CATEGORIES) {
      const urls = hmParser.listingUrls('men', category);
      if (urls === 'discover') throw new Error('expected known pages');
      expect(urls.length).toBeGreaterThan(0);
      for (const url of urls) expect(() => assertAllowedUrl('hm', url)).not.toThrow();
    }
    expect(hmParser.listingUrls('women', 'top')).toBe('discover');
    expect(hmParser.inspection).toBe('inspected');
  });

  it('produces products that all pass normalisation', () => {
    const { items, dropped } = toProductItems(hmParser.parseListing(page), {
      storeId: 'hm', department: 'men', category: 'bottom', pageUrl: URL_1, fetchedAt: page.fetchedAt,
    });
    expect(dropped).toBe(0);
    expect(items.map((item) => item.id)).toEqual(['hm:900000001', 'hm:900000002', 'hm:900000003', 'hm:900000004']);
    expect(items[1]).toMatchObject({ discountPercent: 38, detailFetchedAt: page.fetchedAt });
  });
});
