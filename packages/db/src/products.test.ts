import { makeProduct } from '@stilindex/core/testing';
import { describe, expect, it } from 'vitest';
import { openDb } from './connection';
import {
  activeCatalog,
  applyProductDetails,
  catalogMode,
  catalogVersion,
  crawledStores,
  deleteCrawled,
  getProducts,
  replaceStoreCrawl,
  upsertProducts,
} from './products';
import { onDroppedRow } from './report';

it('upserts by id and reads back identical products', () => {
  const db = openDb(':memory:');
  const first = makeProduct({ id: 'zalando:a', priceSEK: 100 });
  upsertProducts(db, [first]);
  expect(getProducts(db, ['zalando:a'])).toEqual([first]);

  upsertProducts(db, [makeProduct({ id: 'zalando:a', priceSEK: 120 })]);
  expect(getProducts(db, ['zalando:a', 'zalando:missing']).map((p) => p.priceSEK)).toEqual([120]);
});

it('returns products in the order they were asked for', () => {
  const db = openDb(':memory:');
  upsertProducts(db, [makeProduct({ id: 'zalando:a' }), makeProduct({ id: 'zalando:b' })]);
  expect(getProducts(db, ['zalando:b', 'zalando:a']).map((p) => p.id)).toEqual(['zalando:b', 'zalando:a']);
  expect(getProducts(db, [])).toEqual([]);
});

it('refuses to store an invalid product and keeps the batch out', () => {
  const db = openDb(':memory:');
  const bad = { ...makeProduct({ id: 'zalando:bad' }), priceSEK: -5 };
  expect(() => upsertProducts(db, [makeProduct({ id: 'zalando:ok' }), bad])).toThrow();
  expect(getProducts(db, ['zalando:ok'])).toEqual([]);
});

it('never mixes sample and crawled rows', () => {
  const db = openDb(':memory:');
  upsertProducts(db, [makeProduct({ id: 'zalando:s', source: 'sample' })]);
  expect(catalogMode(db)).toBe('sample');
  expect(activeCatalog(db).map((p) => p.id)).toEqual(['zalando:s']);

  upsertProducts(db, [makeProduct({ id: 'zalando:c', source: 'crawl' })]);
  expect(catalogMode(db)).toBe('live');
  expect(activeCatalog(db).map((p) => p.id)).toEqual(['zalando:c']);

  deleteCrawled(db);
  expect(catalogMode(db)).toBe('sample');
  expect(activeCatalog(db).map((p) => p.id)).toEqual(['zalando:s']);
});

it('skips a stored row that no longer validates instead of failing the read', () => {
  const db = openDb(':memory:');
  upsertProducts(db, [makeProduct({ id: 'zalando:ok' })]);
  db.prepare('INSERT INTO products (id, store_id, category, source, data) VALUES (?, ?, ?, ?, ?)').run(
    'zalando:corrupt',
    'zalando',
    'top',
    'sample',
    '{"id":"zalando:corrupt"}',
  );
  expect(activeCatalog(db).map((p) => p.id)).toEqual(['zalando:ok']);
});

it('reports a stored row it has to skip', () => {
  const db = openDb(':memory:');
  const seen: unknown[] = [];
  const stop = onDroppedRow((info) => seen.push(info));
  db.prepare('INSERT INTO products (id, store_id, category, source, data) VALUES (?, ?, ?, ?, ?)').run(
    'zalando:corrupt', 'zalando', 'top', 'sample', '{"id":"zalando:corrupt"}',
  );
  expect(activeCatalog(db)).toEqual([]);
  expect(seen).toEqual([{ table: 'products', id: 'zalando:corrupt', reason: expect.any(String) }]);
  stop();
  activeCatalog(db);
  expect(seen).toHaveLength(1);
});

describe('crawl results', () => {
  const crawled = (id: string, storeId: 'hm' | 'kappahl' = 'hm') => makeProduct({ id: `${storeId}:${id}`, storeId, source: 'crawl' });

  it('replaces one store’s crawled products and leaves everything else alone', () => {
    const db = openDb(':memory:');
    upsertProducts(db, [makeProduct({ id: 'hm:sample-1', storeId: 'hm', source: 'sample' }), crawled('old'), crawled('k1', 'kappahl')]);
    expect(replaceStoreCrawl(db, 'hm', [crawled('new-1'), crawled('new-2')])).toEqual({ inserted: 2, removed: 1 });
    expect(activeCatalog(db).map((p) => p.id)).toEqual(['hm:new-1', 'hm:new-2', 'kappahl:k1']);
    expect(getProducts(db, ['hm:sample-1'])).toHaveLength(1);
  });

  it('refuses a batch holding another store’s product or a sample, and changes nothing', () => {
    const db = openDb(':memory:');
    upsertProducts(db, [crawled('old')]);
    expect(() => replaceStoreCrawl(db, 'hm', [crawled('new'), crawled('k1', 'kappahl')])).toThrow();
    expect(() => replaceStoreCrawl(db, 'hm', [makeProduct({ id: 'hm:s', storeId: 'hm', source: 'sample' })])).toThrow();
    expect(activeCatalog(db).map((p) => p.id)).toEqual(['hm:old']);
  });

  it('applies details to crawled products only and stamps when it did', () => {
    const db = openDb(':memory:');
    upsertProducts(db, [makeProduct({ id: 'hm:sample-1', storeId: 'hm', source: 'sample' }), crawled('a')]);
    const updated = applyProductDetails(
      db,
      [
        { id: 'hm:a', sizes: ['M', 'L'], inStock: false, gtin: '7300000000011' },
        { id: 'hm:sample-1', sizes: ['S'], inStock: true, gtin: null },
        { id: 'hm:unknown', sizes: [], inStock: true, gtin: null },
      ],
      new Date('2026-12-05T11:00:00Z'),
    );
    expect(updated).toBe(1);
    expect(getProducts(db, ['hm:a'])[0]).toMatchObject({
      sizes: ['M', 'L'], inStock: false, gtin: '7300000000011', detailFetchedAt: '2026-12-05T11:00:00.000Z',
    });
    expect(getProducts(db, ['hm:sample-1'])[0]?.sizes).toEqual([]);
  });

  it('counts crawled products per store', () => {
    const db = openDb(':memory:');
    expect(crawledStores(db)).toEqual([]);
    upsertProducts(db, [crawled('a'), crawled('b'), crawled('k1', 'kappahl'), makeProduct({ id: 'hm:sample-1', storeId: 'hm' })]);
    // In the stores' fixed display order.
    expect(crawledStores(db)).toEqual([
      { storeId: 'kappahl', count: 1, lastFetchedAt: '2026-12-05T00:00:00.000Z' },
      { storeId: 'hm', count: 2, lastFetchedAt: '2026-12-05T00:00:00.000Z' },
    ]);
  });
});

it('moves the catalog version on product writes only', () => {
  const db = openDb(':memory:');
  const start = catalogVersion(db);
  upsertProducts(db, [makeProduct({ id: 'zalando:v1' })]);
  const afterInsert = catalogVersion(db);
  expect(afterInsert).toBeGreaterThan(start);
  db.exec("INSERT INTO worker_state (id, heartbeat_at, data) VALUES (1, '2026-12-05T10:00:00.000Z', '[]')");
  expect(catalogVersion(db)).toBe(afterInsert);
  deleteCrawled(db);
  upsertProducts(db, [makeProduct({ id: 'zalando:v1', priceSEK: 1 })]);
  expect(catalogVersion(db)).toBeGreaterThan(afterInsert);
});
