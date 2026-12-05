import { ProductItemSchema, StoreIdSchema, type ProductItem, type StoreId } from '@stilindex/core';
import { transaction, type Db } from './connection';
import { readRows } from './report';

export type CatalogMode = 'sample' | 'live';

const readProducts = (rows: unknown[]): ProductItem[] => readRows('products', rows, ProductItemSchema);

/** Inserts or replaces products by id. The whole batch is rejected if any product is invalid. */
export function upsertProducts(db: Db, items: ProductItem[]): void {
  const valid = items.map((item) => ProductItemSchema.parse(item));
  const statement = db.prepare(
    `INSERT INTO products (id, store_id, category, source, data) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       store_id = excluded.store_id, category = excluded.category, source = excluded.source, data = excluded.data`,
  );
  transaction(db, () => {
    for (const item of valid) statement.run(item.id, item.storeId, item.category, item.source, JSON.stringify(item));
  });
}

/** Products for the given ids, in the order asked for; unknown ids are left out. */
export function getProducts(db: Db, ids: string[]): ProductItem[] {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => '?').join(', ');
  const found = readProducts(db.prepare(`SELECT id, data FROM products WHERE id IN (${placeholders})`).all(...ids));
  const byId = new Map(found.map((item) => [item.id, item]));
  return ids.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
}

/** `live` as soon as any crawled product exists; until then the bundled samples are shown. */
export function catalogMode(db: Db): CatalogMode {
  const crawled = db.prepare("SELECT 1 FROM products WHERE source = 'crawl' LIMIT 1").get();
  return crawled ? 'live' : 'sample';
}

/** The products the app works with right now. Sample and crawled rows never appear together. */
export function activeCatalog(db: Db): ProductItem[] {
  const source = catalogMode(db) === 'live' ? 'crawl' : 'sample';
  return readProducts(db.prepare('SELECT id, data FROM products WHERE source = ? ORDER BY id').all(source));
}

/** Removes every crawled product, which returns the app to sample mode. */
export function deleteCrawled(db: Db): void {
  db.prepare("DELETE FROM products WHERE source = 'crawl'").run();
}

export function countProducts(db: Db, source: ProductItem['source']): number {
  const row = db.prepare('SELECT count(*) AS n FROM products WHERE source = ?').get(source) as { n: number };
  return row.n;
}

const UPSERT = `INSERT INTO products (id, store_id, category, source, data) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT (id) DO UPDATE SET
    store_id = excluded.store_id, category = excluded.category, source = excluded.source, data = excluded.data`;

/**
 * Swaps a store's crawled products for the result of a new crawl, in one
 * step: readers see either the old set or the new one, never a mix. Other
 * stores and the bundled samples are untouched. Throws, changing nothing,
 * if the batch holds anything that is not a crawled product of this store.
 */
export function replaceStoreCrawl(db: Db, storeId: StoreId, items: ProductItem[]): { inserted: number; removed: number } {
  const valid = items.map((item) => ProductItemSchema.parse(item));
  const stray = valid.find((item) => item.storeId !== storeId || item.source !== 'crawl');
  if (stray) throw new Error(`Product ${stray.id} is not a crawled product of ${storeId}`);

  return transaction(db, () => {
    const removed = db.prepare("DELETE FROM products WHERE store_id = ? AND source = 'crawl'").run(storeId).changes;
    const insert = db.prepare(UPSERT);
    for (const item of valid) insert.run(item.id, item.storeId, item.category, item.source, JSON.stringify(item));
    return { inserted: valid.length, removed: Number(removed) };
  });
}

export interface ProductDetail {
  id: string;
  sizes: string[];
  inStock: boolean;
  gtin: string | null;
}

/**
 * Records what a product page said about sizes, stock and product code.
 * Only crawled products that still exist are updated. Returns how many were.
 */
export function applyProductDetails(db: Db, details: ProductDetail[], now: Date = new Date()): number {
  return transaction(db, () => {
    const update = db.prepare("UPDATE products SET data = ? WHERE id = ? AND source = 'crawl'");
    let updated = 0;
    for (const detail of details) {
      const current = getProducts(db, [detail.id])[0];
      if (!current || current.source !== 'crawl') continue;
      const next = ProductItemSchema.parse({
        ...current,
        sizes: detail.sizes,
        inStock: detail.inStock,
        gtin: detail.gtin ?? current.gtin,
        detailFetchedAt: now.toISOString(),
      });
      updated += Number(update.run(JSON.stringify(next), detail.id).changes);
    }
    return updated;
  });
}

/** Moves whenever any product is added, changed or removed. */
export function catalogVersion(db: Db): number {
  const row = db.prepare('SELECT version FROM catalog_version WHERE id = 1').get() as { version: number } | undefined;
  return row?.version ?? 0;
}

/** Which stores have crawled products, how many, and when they were last read. Counted in SQL, not by parsing rows. */
export function crawledStores(db: Db): { storeId: StoreId; count: number; lastFetchedAt: string }[] {
  const rows = db
    .prepare(
      `SELECT store_id AS storeId, count(*) AS count, max(json_extract(data, '$.fetchedAt')) AS lastFetchedAt
       FROM products WHERE source = 'crawl' GROUP BY store_id`,
    )
    .all() as { storeId: string; count: number; lastFetchedAt: string | null }[];
  const byStore = new Map(rows.map((row) => [row.storeId, row]));
  return StoreIdSchema.options.flatMap((storeId) => {
    const row = byStore.get(storeId);
    return row && row.lastFetchedAt ? [{ storeId, count: row.count, lastFetchedAt: row.lastFetchedAt }] : [];
  });
}
