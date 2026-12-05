import { DEFAULT_PROFILE } from '../defaults';
import { CATEGORIES, STORE_IDS, type Category, type OwnedItem, type ProductItem, type StyleProfile } from '../schema';
import { STORES } from '../stores';

const WARDROBE_PRICES: Record<Category, number> = {
  top: 400,
  outerwear: 1200,
  bottom: 900,
  footwear: 1000,
  accessory: 300,
};

const WARDROBE_FITS: Record<Category, string[]> = {
  top: ['oversized'],
  outerwear: ['oversized'],
  bottom: ['wide-leg'],
  footwear: [],
  accessory: [],
};

/**
 * `perCategory` on-profile products in every category, spread over the stores.
 * Ids and prices are fixed, so two calls return equal data.
 */
export function wardrobe(perCategory: number): ProductItem[] {
  return CATEGORIES.flatMap((category, c) =>
    Array.from({ length: perCategory }, (_, i) => {
      const storeId = STORE_IDS[(c + i) % STORE_IDS.length]!;
      return makeProduct({
        id: `${storeId}:w-${category}-${i}`,
        storeId,
        title: `Wardrobe ${category} ${i}`,
        category,
        priceSEK: WARDROBE_PRICES[category] + i * 10,
        colorTags: ['black'],
        styleTags: i % 2 === 0 ? ['rock', 'punk'] : ['rock'],
        fitTags: WARDROBE_FITS[category],
      });
    }),
  );
}

export function makeOwned(overrides: Partial<OwnedItem> = {}): OwnedItem {
  return {
    id: 'owned:test',
    title: 'Owned item',
    category: 'footwear',
    colorTags: ['black'],
    fitTags: [],
    styleTags: [],
    imagePath: 'owned/test.png',
    ...overrides,
  };
}

/** Test data builders. Not used by production code. */

export const profile: StyleProfile = { ...DEFAULT_PROFILE, id: 'p1' };

export function makeProduct(overrides: Partial<ProductItem> = {}): ProductItem {
  const storeId = overrides.storeId ?? 'zalando';
  const store = STORES[storeId];
  return {
    id: `${storeId}:test`,
    storeId,
    storeName: store.name,
    storeLogo: store.monogram,
    title: 'Test item',
    brand: 'Nordvakt',
    category: 'top',
    department: 'men',
    priceSEK: 500,
    originalPriceSEK: null,
    discountPercent: null,
    inStock: true,
    sizes: [],
    imageUrl: 'sample:tee:#1c1c1f',
    productUrl: store.homeUrl,
    fitTags: [],
    colorTags: [],
    styleTags: [],
    gtin: null,
    source: 'sample',
    fetchedAt: '2026-12-05T00:00:00.000Z',
    detailFetchedAt: null,
    ...overrides,
  };
}
