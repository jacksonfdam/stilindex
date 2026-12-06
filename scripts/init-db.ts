/**
 * Creates the database if it is missing and fills it with the sample catalog
 * and a first style profile when it is empty. Safe to run on every start:
 * an existing database is left as it is.
 */
import { join } from 'node:path';
import { openDb } from '../packages/db/src/connection';
import { resolveDataDir } from '../packages/db/src/paths';
import { seedIfEmpty } from '../packages/db/src/seed';

const db = openDb();
try {
  const seeded = seedIfEmpty(db);
  const added = seeded.products > 0 ? ` (added ${seeded.products} sample products)` : '';
  console.log(`Database ready at ${join(resolveDataDir(), 'stilindex.db')}${added}`);
} finally {
  db.close();
}
