import { DEFAULT_PROFILE } from '@stilindex/core';
import { expect, it } from 'vitest';
import { openDb } from './connection';
import {
  LastProfileError,
  createProfile,
  deleteProfile,
  getActiveProfile,
  listProfiles,
  setActiveProfile,
  updateProfile,
} from './profiles';

it('activates the first profile and switches on request', () => {
  const db = openDb(':memory:');
  expect(getActiveProfile(db)).toBeNull();
  const a = createProfile(db, DEFAULT_PROFILE);
  const b = createProfile(db, { ...DEFAULT_PROFILE, name: 'Second' });
  expect(getActiveProfile(db)?.id).toBe(a.id);
  expect(setActiveProfile(db, b.id)).toBe(true);
  expect(setActiveProfile(db, 'nope')).toBe(false);
  expect(getActiveProfile(db)?.id).toBe(b.id);
  expect(listProfiles(db).map((p) => p.name)).toEqual(['Dark streetwear', 'Second']);
});

it('updates a profile in place', () => {
  const db = openDb(':memory:');
  const a = createProfile(db, DEFAULT_PROFILE);
  const updated = updateProfile(db, a.id, { ...DEFAULT_PROFILE, budgetMaxSEK: 6000 });
  expect(updated).toEqual({ ...DEFAULT_PROFILE, id: a.id, budgetMaxSEK: 6000 });
  expect(getActiveProfile(db)?.budgetMaxSEK).toBe(6000);
});

it('returns null when updating an unknown profile', () => {
  expect(updateProfile(openDb(':memory:'), 'x', DEFAULT_PROFILE)).toBeNull();
});

it('rejects an invalid profile', () => {
  const db = openDb(':memory:');
  expect(() => createProfile(db, { ...DEFAULT_PROFILE, budgetMinSEK: 9000 })).toThrow();
  expect(listProfiles(db)).toEqual([]);
});

it('keeps an active profile after deletion and refuses to delete the last one', () => {
  const db = openDb(':memory:');
  const a = createProfile(db, DEFAULT_PROFILE);
  const b = createProfile(db, { ...DEFAULT_PROFILE, name: 'Second' });
  expect(deleteProfile(db, 'nope')).toBe(false);
  expect(deleteProfile(db, a.id)).toBe(true);
  expect(getActiveProfile(db)?.id).toBe(b.id);
  expect(() => deleteProfile(db, b.id)).toThrow(LastProfileError);
  expect(listProfiles(db)).toHaveLength(1);
});
