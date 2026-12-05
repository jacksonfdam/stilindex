import { ProductItemSchema, type ProductItem } from '@stilindex/core';
import { transaction, type Db } from './connection';

export type CatalogMode = 'sample' | 'live';

interface DataRow {
  data: string;
}

/** Parses stored rows, dropping any that no longer match the schema so one bad row cannot break a page. */
function readProducts(rows: unknown[]): ProductItem[] {
  return (rows as DataRow[]).flatMap((row) => {
    try {
      const parsed = ProductItemSchema.safeParse(JSON.parse(row.data));
      return parsed.success ? [parsed.data] : [];
    } catch {
      return [];
    }
  });
}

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
  const found = readProducts(db.prepare(`SELECT data FROM products WHERE id IN (${placeholders})`).all(...ids));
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
  return readProducts(db.prepare('SELECT data FROM products WHERE source = ? ORDER BY id').all(source));
}

/** Removes every crawled product, which returns the app to sample mode. */
export function deleteCrawled(db: Db): void {
  db.prepare("DELETE FROM products WHERE source = 'crawl'").run();
}

export function countProducts(db: Db, source: ProductItem['source']): number {
  const row = db.prepare('SELECT count(*) AS n FROM products WHERE source = ?').get(source) as { n: number };
  return row.n;
}
