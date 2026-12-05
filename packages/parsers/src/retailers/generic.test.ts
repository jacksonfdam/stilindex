import { describe, expect, it } from 'vitest';
import { makeGenericParser } from './generic';
import { fixturePage } from './testing';

const parser = makeGenericParser({ storeId: 'boozt', preferredRunners: ['cloudflare', 'agent-browser'] });
const URL_1 = 'https://www.boozt.com/se/en/men/t-shirts';

describe('generic parser', () => {
  it('reads structured data when the page has it', () => {
    const products = parser.parseListing(fixturePage('generic-listing-jsonld.html', URL_1));
    expect(products.map((p) => [p.title, p.priceSEK, p.sku])).toEqual([
      ['Sample Generic Tee 1', 200, 'G1'], ['Sample Generic Tee 2', 201, 'G2'], ['Sample Generic Tee 3', 202, 'G3'], ['Sample Generic Tee 4', 203, 'G4'],
    ]);
  });

  it('reads embedded data when there is no structured data', () => {
    const products = parser.parseListing(fixturePage('generic-listing-embedded.html', URL_1));
    expect(products).toHaveLength(5);
    expect(products[0]).toMatchObject({ title: 'Sample Generic Jeans 1', url: '/se/en/sample/jeans-1', priceSEK: 500, sku: '8001', brand: 'Sample Label' });
  });

  it('returns nothing for a page with neither, without throwing', () => {
    expect(parser.parseListing(fixturePage('generic-entry.html', URL_1))).toEqual([]);
    expect(parser.parseListing({ ...fixturePage('generic-entry.html', URL_1), html: '' })).toEqual([]);
  });

  it('never guesses addresses: it discovers category pages and follows only a declared next page', () => {
    expect(parser.listingUrls('men', 'top')).toBe('discover');
    expect(parser.inspection).toBe('uninspected');
    expect(parser.pageUrl(URL_1, 2, fixturePage('generic-listing-jsonld.html', URL_1))).toBe(`${URL_1}?page=2`);
    expect(parser.pageUrl(URL_1, 2, fixturePage('generic-listing-embedded.html', URL_1))).toBeNull();
  });
});
