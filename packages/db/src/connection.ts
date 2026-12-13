import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { backfillBody, cleanupLegacyProfileBodies } from './body';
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
  `
  CREATE TABLE crawl_jobs (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('listing', 'detail')),
    store_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'done', 'blocked', 'failed')),
    created_at TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE INDEX crawl_jobs_queue ON crawl_jobs (status, created_at);
  -- A store is crawled by one listing job at a time, whoever asks and however often.
  CREATE UNIQUE INDEX crawl_jobs_one_active_listing ON crawl_jobs (store_id)
    WHERE kind = 'listing' AND status IN ('queued', 'running');
  CREATE TABLE worker_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    heartbeat_at TEXT NOT NULL,
    data TEXT NOT NULL
  );
  `,
  `
  -- A counter that moves whenever a product changes, so readers can reuse a parsed
  -- catalog until it really changed (heartbeats and job updates leave it alone).
  CREATE TABLE catalog_version (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL);
  INSERT INTO catalog_version (id, version) VALUES (1, 0);
  CREATE TRIGGER products_inserted AFTER INSERT ON products BEGIN UPDATE catalog_version SET version = version + 1; END;
  CREATE TRIGGER products_updated AFTER UPDATE ON products BEGIN UPDATE catalog_version SET version = version + 1; END;
  CREATE TRIGGER products_deleted AFTER DELETE ON products BEGIN UPDATE catalog_version SET version = version + 1; END;
  CREATE INDEX crawl_jobs_by_store ON crawl_jobs (store_id, kind, created_at);
  `,
  `
  -- One row per photo analysis: the structured style report as JSON. The photo
  -- itself is never stored. The newest row is the report shown back to the shopper.
  CREATE TABLE analysis_runs (
    id TEXT PRIMARY KEY,
    report TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  `,
  `
  -- The shopper's own body (age, height, weight, proportions): one row, shared
  -- by every style profile. The same body whatever the style.
  CREATE TABLE body_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL
  );
  `,
];

/**
 * Brings the schema up to date. The write lock is taken first and the version
 * read inside it, so when the app and the crawl worker start at the same
 * moment the second one waits and then finds nothing left to do.
 */
function migrate(db: Db): void {
  db.exec('BEGIN IMMEDIATE');
  try {
    const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number };
    for (let version = current; version < MIGRATIONS.length; version += 1) db.exec(MIGRATIONS[version]!);
    if (current < MIGRATIONS.length) db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/**
 * Runs `work` atomically: everything it wrote is rolled back if it throws.
 * With `immediate`, the write lock is taken before `work` reads anything, so
 * a decision based on a read cannot be overtaken by another process.
 */
export function transaction<T>(db: Db, work: () => T, options: { immediate?: boolean } = {}): T {
  db.exec(options.immediate ? 'BEGIN IMMEDIATE' : 'BEGIN');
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
  // One-time: carry an existing shopper's body over from the active profile,
  // then drop the now-defunct body keys the profiles used to store.
  backfillBody(db);
  cleanupLegacyProfileBodies(db);
  return db;
}
