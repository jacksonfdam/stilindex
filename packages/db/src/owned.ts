import { OwnedItemSchema, type OwnedItem } from '@stilindex/core';
import type { Db } from './connection';
import { readRows } from './report';

const readOwned = (rows: unknown[]): OwnedItem[] => readRows('owned_items', rows, OwnedItemSchema);

/** The clothes the user marked as owned, oldest first. */
export function listOwned(db: Db): OwnedItem[] {
  return readOwned(db.prepare('SELECT id, data FROM owned_items ORDER BY rowid').all());
}

export function getOwned(db: Db, id: string): OwnedItem | null {
  return readOwned(db.prepare('SELECT id, data FROM owned_items WHERE id = ?').all(id))[0] ?? null;
}

export function addOwned(db: Db, item: OwnedItem): void {
  const valid = OwnedItemSchema.parse(item);
  db.prepare('INSERT INTO owned_items (id, data) VALUES (?, ?)').run(valid.id, JSON.stringify(valid));
}

/** Removes an owned item and returns it, so the caller can delete its photo. Null when the id is unknown. */
export function deleteOwned(db: Db, id: string): OwnedItem | null {
  const existing = getOwned(db, id);
  if (!existing) return null;
  db.prepare('DELETE FROM owned_items WHERE id = ?').run(id);
  return existing;
}
