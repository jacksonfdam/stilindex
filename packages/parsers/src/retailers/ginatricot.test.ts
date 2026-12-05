import { describe, expect, it } from 'vitest';
import { toProductItems } from '../normalize';
import { ginatricotParser } from './ginatricot';
import { fixturePage } from './testing';

const URL_1 = 'https://www.ginatricot.com/se/klader/knitted';
const page = fixturePage('ginatricot-listing.html', URL_1);

describe('Gina Tricot parser', () => {
  it('reads products from the cards and skips cards missing a price or a link', () => {
    const products = ginatricotParser.parseListing(page);
    expect(products.map((p) => [p.sku, p.title, p.priceText])).toEqual([
      ['900000001', 'Sample Rib Knit', '499,95 SEK'],
      ['900000002', 'Sample Mohair Knit', '699,95 SEK'],
    ]);
    expect(products[0]).toMatchObject({ brand: 'Gina Tricot', imageUrl: 'https://ginatricot-pim.imgix.net/sample/1.jpg' });
  });

  it('never reads the script payload that holds a vendor key', () => {
    expect(JSON.stringify(ginatricotParser.parseListing(page))).not.toContain('FAKE-VENDOR-KEY');
  });

  it('has no men’s department, and knows its knitwear pages', () => {
    expect(ginatricotParser.listingUrls('men', 'top')).toEqual([]);
    expect(ginatricotParser.listingUrls('women', 'top')).toEqual([
      'https://www.ginatricot.com/se/klader/knitted',
      'https://www.ginatricot.com/se/klader/trojor/koftorcardigans',
    ]);
    expect(ginatricotParser.listingUrls('all', 'bottom')).toBe('discover');
  });

  it('returns nothing, without throwing, for a page it does not recognise', () => {
    expect(ginatricotParser.parseListing({ ...page, html: '<html></html>' })).toEqual([]);
  });

  it('produces products that pass normalisation with the price read as 499.95', () => {
    const { items, dropped } = toProductItems(ginatricotParser.parseListing(page), {
      storeId: 'ginatricot', department: 'women', category: 'top', pageUrl: URL_1, fetchedAt: page.fetchedAt,
    });
    expect(dropped).toBe(0);
    expect(items[0]).toMatchObject({ id: 'ginatricot:900000001', priceSEK: 499.95, brand: 'Gina Tricot' });
  });
});
