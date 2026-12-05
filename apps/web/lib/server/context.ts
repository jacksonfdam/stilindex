import { filterCandidates, type OwnedItem, type ProductItem, type StyleProfile } from '@stilindex/core';
import {
  activeCatalog,
  catalogMode,
  getActiveProfile,
  listOwned,
  listProfiles,
  openDb,
  seedIfEmpty,
  setActiveProfile,
  type CatalogMode,
  type Db,
} from '@stilindex/db';

/** Everything a page or route needs to answer a request. */
export interface Context {
  db: Db;
  profile: StyleProfile;
  mode: CatalogMode;
  /** Every product of the current catalog mode. */
  catalog: ProductItem[];
  /** The catalog after the active profile's department and exclusions. */
  candidates: ProductItem[];
  owned: OwnedItem[];
}

// Kept on globalThis so development reloads reuse one handle instead of opening a new one each time.
const holder = globalThis as typeof globalThis & { __stilindexDb?: Db };

function database(): Db {
  if (!holder.__stilindexDb) {
    const db = openDb();
    seedIfEmpty(db);
    holder.__stilindexDb = db;
  }
  return holder.__stilindexDb;
}

/** The active profile, repairing the database if no profile is marked active. */
function activeProfile(db: Db): StyleProfile {
  const active = getActiveProfile(db);
  if (active) return active;

  seedIfEmpty(db);
  const first = listProfiles(db)[0];
  if (!first) throw new Error('No style profile could be loaded or created');
  setActiveProfile(db, first.id);
  return first;
}

/**
 * Reads the current state from the local database. Synchronous on purpose:
 * route handlers and tests call it directly, and server components go
 * through `loadContext`, which first waits for a request.
 */
export function getContext(): Context {
  const db = database();
  const profile = activeProfile(db);
  const catalog = activeCatalog(db);
  return {
    db,
    profile,
    mode: catalogMode(db),
    catalog,
    candidates: filterCandidates(catalog, profile),
    owned: listOwned(db),
  };
}
