import { OwnedItemSchema, type OwnedItem } from '@stilindex/core';
import type { Db } from './connection';

interface DataRow {
  data: string;
}

function readOwned(row: unknown): OwnedItem | null {
  if (!row) return null;
  try {
    const parsed = OwnedItemSchema.safeParse(JSON.parse((row as DataRow).data));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The clothes the user marked as owned, oldest first. */
export function listOwned(db: Db): OwnedItem[] {
  return db
    .prepare('SELECT data FROM owned_items ORDER BY rowid')
    .all()
    .flatMap((row) => {
      const item = readOwned(row);
      return item ? [item] : [];
    });
}

export function getOwned(db: Db, id: string): OwnedItem | null {
  return readOwned(db.prepare('SELECT data FROM owned_items WHERE id = ?').get(id));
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
