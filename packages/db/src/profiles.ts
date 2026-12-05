import { randomUUID } from 'node:crypto';
import {
  StyleProfileInputSchema,
  StyleProfileSchema,
  type StyleProfile,
  type StyleProfileInput,
} from '@stilindex/core';
import { transaction, type Db } from './connection';

/** Thrown when asked to delete the only profile: the app always needs one to work with. */
export class LastProfileError extends Error {
  constructor() {
    super('The last profile cannot be deleted');
    this.name = 'LastProfileError';
  }
}

interface DataRow {
  data: string;
}

function readProfile(row: unknown): StyleProfile | null {
  if (!row) return null;
  try {
    const parsed = StyleProfileSchema.safeParse(JSON.parse((row as DataRow).data));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** All profiles, oldest first. */
export function listProfiles(db: Db): StyleProfile[] {
  return db
    .prepare('SELECT data FROM profiles ORDER BY rowid')
    .all()
    .flatMap((row) => {
      const profile = readProfile(row);
      return profile ? [profile] : [];
    });
}

export function getActiveProfile(db: Db): StyleProfile | null {
  return readProfile(db.prepare('SELECT data FROM profiles WHERE is_active = 1 LIMIT 1').get());
}

/** Stores a new profile. The first profile ever created becomes the active one. */
export function createProfile(db: Db, input: StyleProfileInput): StyleProfile {
  const profile: StyleProfile = { ...StyleProfileInputSchema.parse(input), id: randomUUID() };
  return transaction(db, () => {
    const hasActive = db.prepare('SELECT 1 FROM profiles WHERE is_active = 1 LIMIT 1').get();
    db.prepare('INSERT INTO profiles (id, is_active, data) VALUES (?, ?, ?)').run(
      profile.id,
      hasActive ? 0 : 1,
      JSON.stringify(profile),
    );
    return profile;
  });
}

/** Replaces a profile's contents. Returns null when the id is unknown. */
export function updateProfile(db: Db, id: string, input: StyleProfileInput): StyleProfile | null {
  const profile: StyleProfile = { ...StyleProfileInputSchema.parse(input), id };
  const result = db.prepare('UPDATE profiles SET data = ? WHERE id = ?').run(JSON.stringify(profile), id);
  return result.changes > 0 ? profile : null;
}

/**
 * Deletes a profile. Returns false when the id is unknown. If the active
 * profile is deleted, the oldest remaining one becomes active.
 */
export function deleteProfile(db: Db, id: string): boolean {
  return transaction(db, () => {
    const row = db.prepare('SELECT is_active FROM profiles WHERE id = ?').get(id) as { is_active: number } | undefined;
    if (!row) return false;
    const { n } = db.prepare('SELECT count(*) AS n FROM profiles').get() as { n: number };
    if (n <= 1) throw new LastProfileError();

    db.prepare('DELETE FROM profiles WHERE id = ?').run(id);
    if (row.is_active === 1) {
      db.prepare('UPDATE profiles SET is_active = 1 WHERE rowid = (SELECT min(rowid) FROM profiles)').run();
    }
    return true;
  });
}

/** Makes one profile the active one. Returns false when the id is unknown. */
export function setActiveProfile(db: Db, id: string): boolean {
  return transaction(db, () => {
    if (!db.prepare('SELECT 1 FROM profiles WHERE id = ?').get(id)) return false;
    db.prepare('UPDATE profiles SET is_active = (id = ?)').run(id);
    return true;
  });
}
