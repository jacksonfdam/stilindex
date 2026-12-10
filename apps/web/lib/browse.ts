import {
  CATEGORIES,
  StoreIdSchema,
  filterCandidates,
  scoreItem,
  type Category,
  type ProductItem,
  type StoreId,
  type StyleProfile,
} from '@stilindex/core';
import { z } from 'zod';

/** How many products one browse row shows. */
export const ROW_LIMIT = 24;

const MAX_PRICE = 1_000_000;

export interface BrowseQuery {
  store?: StoreId;
  /** Highest price to show, in SEK. */
  max?: number;
  /** `profile` hides everything the active profile excludes. */
  fit: 'profile' | 'all';
}

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? undefined : value);

const MaxSchema = z.coerce.number().int().min(0).max(MAX_PRICE);

/**
 * Reads the browse filters from the URL. A value that does not make sense is
 * ignored rather than rejected: a hand-edited link still shows a page.
 */
export function parseBrowseQuery(params: Record<string, string | string[] | undefined>): BrowseQuery {
  const query: BrowseQuery = { fit: first(params.fit) === 'profile' ? 'profile' : 'all' };

  const store = StoreIdSchema.safeParse(first(params.store));
  if (store.success) query.store = store.data;

  const rawMax = first(params.max);
  if (rawMax !== undefined && rawMax.trim() !== '') {
    const max = MaxSchema.safeParse(rawMax);
    if (max.success) query.max = max.data;
  }
  return query;
}

export interface BrowseRow {
  category: Category;
  items: ProductItem[];
}

/**
 * Products grouped into one row per category, best match for the profile first.
 *
 * The active profile's department (its gender section) and stock always apply:
 * Browse never shows the other department or sold-out items. The "match my
 * profile" toggle (`fit`) adds the profile's exclusions on top.
 */
export function browseRows(catalog: ProductItem[], profile: StyleProfile, query: BrowseQuery): BrowseRow[] {
  const inDepartment = catalog.filter(
    (item) =>
      item.inStock &&
      (profile.department === 'all' || item.department === 'all' || item.department === profile.department),
  );
  const pool = (query.fit === 'profile' ? filterCandidates(catalog, profile) : inDepartment).filter(
    (item) =>
      (query.store === undefined || item.storeId === query.store) &&
      (query.max === undefined || item.priceSEK <= query.max),
  );

  return CATEGORIES.flatMap((category) => {
    const items = pool
      .filter((item) => item.category === category)
      .map((item) => ({ item, score: scoreItem(item, profile) }))
      .sort((a, b) => b.score - a.score || a.item.priceSEK - b.item.priceSEK || a.item.id.localeCompare(b.item.id))
      .slice(0, ROW_LIMIT)
      .map(({ item }) => item);
    return items.length > 0 ? [{ category, items }] : [];
  });
}
