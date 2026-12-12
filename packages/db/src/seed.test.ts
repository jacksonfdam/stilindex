import {
  CATEGORIES,
  DEFAULT_PROFILE,
  PRESET_PROFILES,
  ProductItemSchema,
  STORES,
  STORE_IDS,
  filterCandidates,
  normalizeTitle,
  suggestLooks,
  type ProductItem,
} from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { openDb } from './connection';
import { activeCatalog, catalogMode } from './products';
import { getActiveProfile, listProfiles } from './profiles';
import { SAMPLE_BRANDS } from './sample-brands';
import { SAMPLE_CATALOG, seedIfEmpty } from './seed';

const catalog = SAMPLE_CATALOG;
const profile = { ...DEFAULT_PROFILE, id: 'p' };

describe('sample catalog', () => {
  it('is valid, clearly labelled sample data', () => {
    expect(catalog.length).toBeGreaterThanOrEqual(84);
    expect(catalog.length).toBeLessThanOrEqual(160);
    for (const product of catalog) {
      expect(ProductItemSchema.parse(product)).toEqual(product);
      expect(product.source).toBe('sample');
      expect(product.id).toMatch(new RegExp(`^${product.storeId}:sample-\\d+$`));
      expect(product.imageUrl).toMatch(/^sample:[a-z-]+:#[0-9a-f]{6}$/);
      expect(product.productUrl).toBe(STORES[product.storeId].homeUrl);
      expect(product.storeLogo).toBe(STORES[product.storeId].monogram);
      expect(SAMPLE_BRANDS).toContain(product.brand);
      expect(['men', 'women', 'all']).toContain(product.department);
    }
    expect(new Set(catalog.map((product) => product.id)).size).toBe(catalog.length);
  });

  it('covers every category and store', () => {
    for (const category of CATEGORIES) {
      expect(catalog.filter((product) => product.category === category).length).toBeGreaterThanOrEqual(10);
    }
    for (const storeId of STORE_IDS) {
      expect(catalog.filter((product) => product.storeId === storeId).length).toBeGreaterThanOrEqual(8);
    }
  });

  it('sells some garments in several stores, some sharing a GTIN', () => {
    const groups = Map.groupBy(catalog, (product) => normalizeTitle(product.brand, product.title));
    const multiStore = [...groups.values()].filter((group) => new Set(group.map((p) => p.storeId)).size >= 2);
    expect(multiStore.length).toBeGreaterThanOrEqual(6);
    expect(multiStore.some((group) => group.every((p) => p.gtin !== null && p.gtin === group[0]!.gtin))).toBe(true);
    expect(multiStore.some((group) => new Set(group.map((p) => p.priceSEK)).size >= 2)).toBe(true);
  });

  it('includes reduced prices with a derived discount', () => {
    const reduced = catalog.filter((product) => product.originalPriceSEK !== null);
    expect(reduced.length).toBeGreaterThanOrEqual(10);
    for (const product of reduced) {
      expect(product.originalPriceSEK!).toBeGreaterThan(product.priceSEK);
      expect(product.discountPercent).toBeGreaterThan(0);
    }
  });

  it('includes items the default profile must filter out', () => {
    const kept = filterCandidates(catalog, profile);
    expect(kept.length).toBeLessThan(catalog.length - 5);
    const dropped = catalog.filter((product) => !kept.includes(product)).map((product) => product.title.toLowerCase());
    expect(dropped.some((title) => title.includes('skinny'))).toBe(true);
    expect(dropped.some((title) => title.includes('band tee'))).toBe(true);
    expect(dropped.some((title) => title.includes('logo'))).toBe(true);
  });

  it('yields at least six in-budget looks for the default profile, some mixing stores', () => {
    const looks = suggestLooks({ candidates: filterCandidates(catalog, profile), profile, limit: 8 });
    expect(looks.length).toBeGreaterThanOrEqual(6);
    expect(looks.every((look) => look.budget.status === 'within')).toBe(true);
    const storesIn = (look: (typeof looks)[number]) =>
      new Set(Object.values(look.pieces).map((piece) => (piece.item as ProductItem).storeId)).size;
    expect(looks.some((look) => storesIn(look) >= 2)).toBe(true);
  });
});

describe('seedIfEmpty', () => {
  it('inserts the samples and the preset profiles once', () => {
    const db = openDb(':memory:');
    expect(seedIfEmpty(db)).toEqual({ products: catalog.length, profilesCreated: PRESET_PROFILES.length });
    expect(seedIfEmpty(db)).toEqual({ products: 0, profilesCreated: 0 });
    expect(catalogMode(db)).toBe('sample');
    expect(activeCatalog(db)).toHaveLength(catalog.length);
    expect(getActiveProfile(db)?.name).toBe('Dark streetwear');
    expect(listProfiles(db)).toHaveLength(PRESET_PROFILES.length);
  });
});
