import { makeProduct } from '@stilindex/core/testing';
import { expect, it } from 'vitest';
import { openDb } from './connection';
import { activeCatalog, catalogMode, deleteCrawled, getProducts, upsertProducts } from './products';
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
