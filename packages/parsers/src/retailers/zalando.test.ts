import { CATEGORIES } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { assertAllowedUrl } from '../honest/allowlist';
import { toProductItems } from '../normalize';
import { fixturePage } from './testing';
import { zalandoParser } from './zalando';

const URL_1 = 'https://www.zalando.se/man-klader-byxor/';
const page = fixturePage('zalando-listing.html', URL_1);

describe('Zalando parser', () => {
  it('reads the brand and the product name apart', () => {
    const products = zalandoParser.parseListing(page);
    expect(products[0]).toMatchObject({
      brand: 'Sample Label',
      title: 'WIDE - Byxor - black',
      url: 'https://www.zalando.se/sample-label-wide-trousers-black-sl122a00a-q11.html',
      sku: 'sl122a00a-q11',
      priceText: '799,00 kr',
      originalPriceText: null,
      imageUrl: 'https://img01.ztat.net/article/sample/1.jpg?imwidth=300&filter=packshot',
    });
  });

  it('takes the original price only from "Ordinarie pris", never from an average or a lowest price', () => {
    const [, averaged, reduced, from] = zalandoParser.parseListing(page);
    expect(averaged).toMatchObject({ title: 'CARGO - Cargobyxor - olive', priceText: '1 049,00 kr', originalPriceText: null });
    expect(reduced).toMatchObject({ title: 'CHINO - Chinos - sand', priceText: '479,00 kr', originalPriceText: '599,00 kr' });
    expect(from).toMatchObject({ title: 'Träningsbyxor - grey', priceText: '349,00 kr' });
  });

  it('skips sponsored collections and outfits, which are not products', () => {
    expect(zalandoParser.parseListing(page).map((product) => product.sku)).toEqual([
      'sl122a00a-q11', 'ew122a00b-n11', 'sl122a00c-b11', 'ew122a00d-c11',
    ]);
  });

  it('returns nothing, without throwing, for a page it does not recognise', () => {
    expect(zalandoParser.parseListing({ ...page, html: '' })).toEqual([]);
    expect(zalandoParser.parseListing({ ...page, html: '<article><h3><span>A</span><span>B</span></h3></article>' })).toEqual([]);
  });

  it('pages with a p parameter', () => {
    expect(zalandoParser.pageUrl(URL_1, 2, page)).toBe(`${URL_1}?p=2`);
    expect(zalandoParser.pageUrl(`${URL_1}?p=2`, 3, page)).toBe(`${URL_1}?p=3`);
  });

  it('knows the category pages of both departments, every category included, all on its own host', () => {
    for (const department of ['men', 'women'] as const) {
      for (const category of CATEGORIES) {
        const urls = zalandoParser.listingUrls(department, category);
        if (urls === 'discover') throw new Error(`expected known ${department}'s pages`);
        expect(urls.length).toBeGreaterThan(0);
        for (const url of urls) expect(() => assertAllowedUrl('zalando', url)).not.toThrow();
      }
    }
    expect(zalandoParser.listingUrls('men', 'bottom')).toContain('https://www.zalando.se/man-klader-byxor/');
    expect(zalandoParser.listingUrls('men', 'outerwear')).toContain('https://www.zalando.se/man-klader-jackor/');
    expect(zalandoParser.inspection).toBe('inspected');
  });

  it('reads the women’s pages from the women’s menu, never a filtered or search page', () => {
    expect(zalandoParser.listingUrls('women', 'bottom')).toEqual([
      'https://www.zalando.se/damklader-byxor/',
      'https://www.zalando.se/damklader-jeans/',
      'https://www.zalando.se/damklader-kjolar/',
    ]);
    expect(zalandoParser.listingUrls('women', 'outerwear')).toEqual(['https://www.zalando.se/damklader-jackor/', 'https://www.zalando.se/damklader-kappor/']);
    expect(zalandoParser.listingUrls('women', 'footwear')).toEqual(['https://www.zalando.se/damskor/']);
    expect(zalandoParser.listingUrls('women', 'accessory')).toEqual(['https://www.zalando.se/dam-accessoarer/']);
    for (const category of CATEGORIES) {
      const urls = zalandoParser.listingUrls('women', category);
      if (urls !== 'discover') for (const url of urls) expect(new URL(url).search).toBe('');
    }
  });

  it('prefers backends that return the page, so this parser reads it, and keeps the paid model backend last', () => {
    expect(zalandoParser.preferredRunners).toEqual(['cloudflare', 'agent-browser', 'browser-use']);
  });

  it('produces products that all pass normalisation, with the brand on its own', () => {
    const { items, dropped } = toProductItems(zalandoParser.parseListing(page), {
      storeId: 'zalando', department: 'men', category: 'bottom', pageUrl: URL_1, fetchedAt: page.fetchedAt,
    });
    expect(dropped).toBe(0);
    expect(items.map((item) => [item.id, item.brand, item.priceSEK, item.originalPriceSEK])).toEqual([
      ['zalando:sl122a00a-q11', 'Sample Label', 799, null],
      ['zalando:ew122a00b-n11', 'Example Works', 1049, null],
      ['zalando:sl122a00c-b11', 'Sample Label', 479, 599],
      ['zalando:ew122a00d-c11', 'Example Works', 349, null],
    ]);
  });
});
