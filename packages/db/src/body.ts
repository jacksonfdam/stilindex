import { BodyProfileSchema, EMPTY_BODY, type BodyProfile } from '@stilindex/core';
import type { Db } from './connection';

/** The shopper's shared body, or an empty one when nothing is stored or it is unreadable. */
export function getBody(db: Db): BodyProfile {
  const row = db.prepare('SELECT data FROM body_profile WHERE id = 1').get() as { data: string } | undefined;
  if (!row) return EMPTY_BODY;
  const parsed = BodyProfileSchema.safeParse(JSON.parse(row.data));
  return parsed.success ? parsed.data : EMPTY_BODY;
}

/** Stores the one shared body, replacing whatever was there. */
export function saveBody(db: Db, body: BodyProfile): BodyProfile {
  const value = BodyProfileSchema.parse(body);
  db.prepare(
    `INSERT INTO body_profile (id, data) VALUES (1, ?)
     ON CONFLICT (id) DO UPDATE SET data = excluded.data`,
  ).run(JSON.stringify(value));
  return value;
}

const isEmpty = (b: BodyProfile): boolean =>
  b.age === null && b.heightCm === null && b.weightKg === null && b.proportions === '';

/**
 * One-time upgrade helper: if no shared body is stored yet, seed it from the
 * active profile's JSON, which carried the body before it was split out. Keeps
 * a shopper's existing measurements after the upgrade; a no-op otherwise.
 */
export function backfillBody(db: Db): void {
  if (db.prepare('SELECT 1 FROM body_profile WHERE id = 1').get()) return;
  const row = db.prepare('SELECT data FROM profiles WHERE is_active = 1 LIMIT 1').get() as { data: string } | undefined;
  if (!row) return;
  let raw: unknown;
  try {
    raw = JSON.parse(row.data);
  } catch {
    return;
  }
  // Zod strips the profile's other keys, leaving just the old body fields.
  const parsed = BodyProfileSchema.safeParse(raw);
  if (!parsed.success || isEmpty(parsed.data)) return;
  saveBody(db, parsed.data);
}

/**
 * One-time cleanup: drop the body keys that profiles stored before the body was
 * split out. The JSON is rewritten only for rows that still carry one, so a
 * second run touches nothing. Run after {@link backfillBody} so the measurements
 * are captured before they are removed.
 */
export function cleanupLegacyProfileBodies(db: Db): void {
  db.prepare(
    `UPDATE profiles
     SET data = json_remove(data, '$.age', '$.heightCm', '$.weightKg', '$.proportions')
     WHERE EXISTS (
       SELECT 1 FROM json_each(profiles.data) WHERE key IN ('age', 'heightCm', 'weightKg', 'proportions')
     )`,
  ).run();
}
