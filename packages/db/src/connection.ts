import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { resolveDataDir } from './paths';

export type Db = DatabaseSync;

const IN_MEMORY = ':memory:';

/**
 * Schema changes, applied in order and tracked by `PRAGMA user_version`.
 * Never edit an entry that has shipped; append a new one.
 * Each table keeps the validated object as JSON in `data`; the other columns exist for filtering.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE products (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    category TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('sample', 'crawl')),
    data TEXT NOT NULL
  );
  CREATE INDEX products_source ON products (source);
  CREATE TABLE profiles (
    id TEXT PRIMARY KEY,
    is_active INTEGER NOT NULL DEFAULT 0,
    data TEXT NOT NULL
  );
  CREATE TABLE owned_items (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );
  `,
];

function migrate(db: Db): void {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let version = row.user_version; version < MIGRATIONS.length; version += 1) {
    transaction(db, () => {
      db.exec(MIGRATIONS[version]!);
      db.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

/** Runs `work` atomically: everything it wrote is rolled back if it throws. */
export function transaction<T>(db: Db, work: () => T): T {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/**
 * Opens the local database, creating the data directory and schema when missing.
 * Pass `':memory:'` for a throwaway database in tests.
 */
export function openDb(file?: string): Db {
  let path = file;
  if (path === undefined) {
    const dir = resolveDataDir();
    mkdirSync(dir, { recursive: true });
    path = join(dir, 'stilindex.db');
  }

  const db = new DatabaseSync(path);
  // The app and the crawl worker share this file, so writers wait for each other instead of failing.
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA foreign_keys = ON');
  if (path !== IN_MEMORY) db.exec('PRAGMA journal_mode = WAL');
  migrate(db);
  return db;
}
