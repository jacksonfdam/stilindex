import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { makeProduct } from '@stilindex/core/testing';
import { expect, it } from 'vitest';
import { openDb } from './connection';
import { getProducts } from './products';

const newFile = () => join(mkdtempSync(join(tmpdir(), 'stilindex-db-')), 'a.db');

const TABLES = ['products', 'profiles', 'owned_items', 'crawl_jobs', 'worker_state'];

it('applies each migration once when two connections open the same new file', () => {
  const file = newFile();
  const a = openDb(file);
  const b = openDb(file);
  expect(b.prepare('PRAGMA user_version').get()).toEqual({ user_version: 2 });
  for (const table of TABLES) {
    expect(a.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)).toEqual({ n: 1 });
  }
  a.close();
  b.close();
});

it('upgrades a version-1 database without losing rows', () => {
  const file = newFile();
  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE products (id TEXT PRIMARY KEY, store_id TEXT NOT NULL, category TEXT NOT NULL,
      source TEXT NOT NULL CHECK (source IN ('sample', 'crawl')), data TEXT NOT NULL);
    CREATE INDEX products_source ON products (source);
    CREATE TABLE profiles (id TEXT PRIMARY KEY, is_active INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL);
    CREATE TABLE owned_items (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    PRAGMA user_version = 1;
  `);
  const kept = makeProduct({ id: 'zalando:kept' });
  old.prepare('INSERT INTO products (id, store_id, category, source, data) VALUES (?, ?, ?, ?, ?)').run(
    kept.id, kept.storeId, kept.category, kept.source, JSON.stringify(kept),
  );
  old.close();

  const db = openDb(file);
  expect(getProducts(db, ['zalando:kept'])).toEqual([kept]);
  expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 2 });
  db.close();
});

it('allows only one active listing job per store at the database level', () => {
  const db = openDb(':memory:');
  const insert = db.prepare("INSERT INTO crawl_jobs (id, kind, store_id, status, created_at, data) VALUES (?, 'listing', 'hm', ?, '2026-12-05T10:00:00.000Z', '{}')");
  insert.run('a', 'queued');
  expect(() => insert.run('b', 'running')).toThrow();
  insert.run('c', 'done');
});
