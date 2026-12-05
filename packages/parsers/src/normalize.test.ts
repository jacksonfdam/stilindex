import { describe, expect, it } from 'vitest';
import { toProductItem, toProductItems } from './normalize';
import { EMPTY_RAW_PRODUCT, type RawProduct } from './types';

const ctx = {
  storeId: 'hm',
  department: 'men',
  category: 'bottom',
  pageUrl: 'https://www2.hm.com/sv_se/herr/produkter/jeans.html',
  fetchedAt: '2026-12-05T10:00:00.000Z',
} as const;

const raw = (over: Partial<RawProduct> = {}): RawProduct => ({
  ...EMPTY_RAW_PRODUCT,
  sku: '1311674007',
  url: '/sv_se/productpage.1311674007.html',
  title: 'Regular Jeans',
  brand: 'H&M',
  priceSEK: 299,
  imageUrl: 'https://image.hm.com/a.jpg',
  colour: 'Svart',
  ...over,
});

describe('toProductItem', () => {
  it('builds a valid crawled product from a relative link', () => {
    expect(toProductItem(raw(), ctx)).toMatchObject({
      id: 'hm:1311674007',
      storeId: 'hm',
      storeName: 'H&M',
      productUrl: 'https://www2.hm.com/sv_se/productpage.1311674007.html',
      source: 'crawl',
      category: 'bottom',
      department: 'men',
      colorTags: ['black'],
      priceSEK: 299,
      inStock: true,
      sizes: [],
      fetchedAt: ctx.fetchedAt,
      detailFetchedAt: null,
    });
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'http://www2.hm.com/p', 'https://evil.example/p', '//evil.example/p', '', '   '])(
    'drops a product whose link is "%s"',
    (url) => {
      expect(toProductItem(raw({ url }), ctx)).toBeNull();
    },
  );

  it.each([0, -5, 1_000_001, Number.NaN, Number.POSITIVE_INFINITY])('drops a product priced %s', (priceSEK) => {
    expect(toProductItem(raw({ priceSEK }), ctx)).toBeNull();
  });

  it('drops a product with no readable price, no title or no https image', () => {
    expect(toProductItem(raw({ priceSEK: null, priceText: 'Slutsåld' }), ctx)).toBeNull();
    expect(toProductItem(raw({ title: ' <b></b> ' }), ctx)).toBeNull();
    expect(toProductItem(raw({ imageUrl: 'http://image.hm.com/a.jpg' }), ctx)).toBeNull();
    expect(toProductItem(raw({ imageUrl: 'data:image/png;base64,AAAA' }), ctx)).toBeNull();
    expect(toProductItem(raw({ imageUrl: null }), ctx)).toBeNull();
  });

  it('cleans markup and control characters out of a title and caps its length', () => {
    expect(toProductItem(raw({ title: 'Regular <img src=x onerror=alert(1)> Jeans\u0000' }), ctx)?.title).toBe('Regular Jeans');
    expect(toProductItem(raw({ title: 'x'.repeat(500) }), ctx)?.title).toHaveLength(200);
  });

  it('hashes a sku that does not fit the id alphabet, stably', () => {
    const a = toProductItem(raw({ sku: 'AB.123/4' }), ctx)!;
    const b = toProductItem(raw({ sku: 'AB.123/4' }), ctx)!;
    expect(a.id).toMatch(/^hm:u[0-9a-f]{16}$/);
    expect(a.id).toBe(b.id);
    expect(toProductItem(raw({ sku: null }), ctx)!.id).toMatch(/^hm:u[0-9a-f]{16}$/);
    expect(toProductItem(raw({ sku: null, url: '/sv_se/productpage.999.html' }), ctx)!.id).not.toBe(toProductItem(raw({ sku: null }), ctx)!.id);
  });

  it('reads prices from text and keeps an original price only when it is higher', () => {
    expect(toProductItem(raw({ priceSEK: null, priceText: '179,70 kr.', originalPriceText: 'Ursprungspris: 599 kr.' }), ctx)).toMatchObject({
      priceSEK: 179.7, originalPriceSEK: 599, discountPercent: 70,
    });
    expect(toProductItem(raw({ originalPriceSEK: 199 }), ctx)).toMatchObject({ originalPriceSEK: null, discountPercent: null });
  });

  it('marks stock as known when the listing carried sizes', () => {
    expect(toProductItem(raw({ sizes: [' 30/32 ', '', '32/32'], inStock: false }), ctx)).toMatchObject({
      sizes: ['30/32', '32/32'], inStock: false, detailFetchedAt: ctx.fetchedAt,
    });
  });

  it('resolves a relative image against the page', () => {
    expect(toProductItem(raw({ imageUrl: '/img/a.jpg' }), ctx)?.imageUrl).toBe('https://www2.hm.com/img/a.jpg');
  });
});

describe('toProductItems', () => {
  it('removes duplicates and counts what it dropped', () => {
    expect(toProductItems([raw(), raw(), raw({ url: 'javascript:1' })], ctx)).toMatchObject({ items: [{ id: 'hm:1311674007' }], dropped: 2 });
    expect(toProductItems([], ctx)).toEqual({ items: [], dropped: 0 });
  });
});
