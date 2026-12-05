import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, ProductItemSchema, STORE_IDS, STORES, StyleProfileInputSchema } from './index';

const product = {
  id: 'zalando:abc',
  storeId: 'zalando',
  storeName: 'Zalando',
  storeLogo: '/monograms/zalando.svg',
  title: 'Wide jeans',
  brand: 'Nordvakt',
  category: 'bottom',
  department: 'men',
  priceSEK: 899,
  originalPriceSEK: null,
  discountPercent: null,
  inStock: true,
  sizes: [],
  imageUrl: 'sample:wide-jeans:#1c1c1f',
  productUrl: 'https://www.zalando.se/man-home/',
  fitTags: ['wide-leg'],
  colorTags: ['black'],
  styleTags: ['rock'],
  gtin: null,
  source: 'sample',
  fetchedAt: '2026-12-05T00:00:00.000Z',
  detailFetchedAt: null,
};

describe('schemas', () => {
  it('accepts a valid product', () => {
    expect(ProductItemSchema.parse(product)).toEqual(product);
  });

  it('rejects a negative or non-finite price', () => {
    expect(ProductItemSchema.safeParse({ ...product, priceSEK: -1 }).success).toBe(false);
    expect(ProductItemSchema.safeParse({ ...product, priceSEK: Number.NaN }).success).toBe(false);
  });

  it('has seven stores, each with a home URL and hosts', () => {
    expect(STORE_IDS).toHaveLength(7);
    for (const id of STORE_IDS) {
      expect(new URL(STORES[id].homeUrl).protocol).toBe('https:');
      expect(STORES[id].hosts.length).toBeGreaterThan(0);
    }
  });

  it('accepts the default profile', () => {
    expect(StyleProfileInputSchema.safeParse(DEFAULT_PROFILE).success).toBe(true);
  });

  it('rejects a budget whose minimum exceeds its maximum', () => {
    const result = StyleProfileInputSchema.safeParse({ ...DEFAULT_PROFILE, budgetMinSEK: 5000, budgetMaxSEK: 4000 });
    expect(result.success).toBe(false);
  });

  it('rejects negative, non-numeric and absurd budgets', () => {
    for (const bad of [-1, Number.NaN, '3000', 10_000_001]) {
      expect(StyleProfileInputSchema.safeParse({ ...DEFAULT_PROFILE, budgetMaxSEK: bad }).success).toBe(false);
    }
  });

  it('rejects more than 30 tags or a tag longer than 40 characters', () => {
    expect(StyleProfileInputSchema.safeParse({ ...DEFAULT_PROFILE, styleTags: Array(31).fill('x') }).success).toBe(false);
    expect(StyleProfileInputSchema.safeParse({ ...DEFAULT_PROFILE, exclusions: ['x'.repeat(41)] }).success).toBe(false);
  });
});
