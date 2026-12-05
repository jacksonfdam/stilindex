import { DEFAULT_PROFILE } from '../defaults';
import type { ProductItem, StyleProfile } from '../schema';
import { STORES } from '../stores';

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
