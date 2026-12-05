import { describe, expect, it } from 'vitest';
import { assertAllowedUrl } from '../honest/allowlist';
import { toProductItems } from '../normalize';
import { kappahlParser } from './kappahl';
import { fixturePage, withoutInlineScripts } from './testing';

const URL_1 = 'https://www.kappahl.com/sv-se/herr/jeans';
const page = fixturePage('kappahl-listing.html', URL_1);
const ctx = { storeId: 'kappahl', department: 'men', category: 'bottom', pageUrl: URL_1, fetchedAt: page.fetchedAt } as const;

describe('Kappahl parser', () => {
  it('reads products from the page data', () => {
    const products = kappahlParser.parseListing(page);
    expect(products).toHaveLength(3);
    expect(products[0]).toMatchObject({
      title: 'Sample Regular Jeans', brand: 'Sample Label', sku: '900001', url: '/sv-se/herr/jeans/regular/900001',
      priceSEK: 599, originalPriceSEK: null, imageUrl: 'https://static.kappahl.com/globalassets/sample/1.jpg', colour: 'Svart', inStock: true,
    });
    expect(products[1]).toMatchObject({ priceSEK: 179.7, originalPriceSEK: 599 });
    expect(products[2]).toMatchObject({ inStock: false });
  });

  it('falls back to the cards when the page data is gone', () => {
    const products = kappahlParser.parseListing(fixturePage('kappahl-listing.html', URL_1, withoutInlineScripts));
    expect(products.map((p) => [p.sku, p.title])).toEqual([
      ['900001', 'Sample Regular Jeans'], ['900002', 'Sample Loose Jeans'], ['900003', 'Sample Straight Jeans'],
    ]);
    const { items, dropped } = toProductItems(products, ctx);
    expect(dropped).toBe(0);
    expect(items[1]).toMatchObject({ priceSEK: 179.7, originalPriceSEK: 599, discountPercent: 70 });
  });

  it('returns nothing, without throwing, for a page it does not recognise', () => {
    expect(kappahlParser.parseListing({ ...page, html: '<html><body><p>Hej</p></body></html>' })).toEqual([]);
    expect(kappahlParser.parseListing({ ...page, html: '<script>window.CURRENT_PAGE = {"products":"soon"};</script>' })).toEqual([]);
  });

  it('knows the men’s category pages on its own host and has no men’s shoes', () => {
    const urls = kappahlParser.listingUrls('men', 'bottom');
    expect(urls).toEqual(['https://www.kappahl.com/sv-se/herr/jeans', 'https://www.kappahl.com/sv-se/herr/byxor']);
    for (const url of urls as string[]) expect(() => assertAllowedUrl('kappahl', url)).not.toThrow();
    expect(kappahlParser.listingUrls('men', 'footwear')).toEqual([]);
    expect(kappahlParser.listingUrls('women', 'top')).toBe('discover');
  });

  it('pages only where the page says there is a next page', () => {
    expect(kappahlParser.pageUrl(URL_1, 2, page)).toBeNull();
    expect(kappahlParser.pageUrl(URL_1, 2, { ...page, html: '<link rel="next" href="/sv-se/herr/jeans?page=2">' })).toBe(`${URL_1}?page=2`);
  });

  it('produces products that all pass normalisation', () => {
    const { items, dropped } = toProductItems(kappahlParser.parseListing(page), ctx);
    expect(dropped).toBe(0);
    expect(items.map((item) => item.id)).toEqual(['kappahl:900001', 'kappahl:900002', 'kappahl:900003']);
    expect(items[0]).toMatchObject({ colorTags: ['black'], productUrl: 'https://www.kappahl.com/sv-se/herr/jeans/regular/900001' });
  });
});
