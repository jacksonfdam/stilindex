import { EMPTY_BODY } from '@stilindex/core';
import { expect, it } from 'vitest';
import { openDb } from './connection';
import { backfillBody, getBody, saveBody } from './body';

it('returns an empty body on a fresh database', () => {
  const db = openDb(':memory:');
  expect(getBody(db)).toEqual(EMPTY_BODY);
});

it('stores and reads back a body, overwriting on the next save', () => {
  const db = openDb(':memory:');
  saveBody(db, { age: 34, heightCm: 182, weightKg: 78, proportions: 'long legs' });
  expect(getBody(db)).toEqual({ age: 34, heightCm: 182, weightKg: 78, proportions: 'long legs' });

  saveBody(db, { ...EMPTY_BODY, heightCm: 190 });
  expect(getBody(db)).toEqual({ age: null, heightCm: 190, weightKg: null, proportions: '' });
});

it('backfills the body from the active profile when none is stored yet', () => {
  const db = openDb(':memory:');
  // An old-shape profile row, carrying the body the way it used to.
  db.prepare('INSERT INTO profiles (id, is_active, data) VALUES (?, 1, ?)').run(
    'p1',
    JSON.stringify({ id: 'p1', name: 'Old', department: 'men', age: 45, heightCm: 187, weightKg: 100, proportions: 'broad' }),
  );

  backfillBody(db);

  expect(getBody(db)).toEqual({ age: 45, heightCm: 187, weightKg: 100, proportions: 'broad' });
});

it('does not overwrite an already-stored body when backfilling', () => {
  const db = openDb(':memory:');
  saveBody(db, { age: 30, heightCm: 170, weightKg: 65, proportions: '' });
  db.prepare('INSERT INTO profiles (id, is_active, data) VALUES (?, 1, ?)').run(
    'p1',
    JSON.stringify({ id: 'p1', name: 'Old', department: 'men', age: 99, heightCm: 200, weightKg: 120, proportions: 'x' }),
  );

  backfillBody(db);

  expect(getBody(db)).toEqual({ age: 30, heightCm: 170, weightKg: 65, proportions: '' });
});

it('leaves the body empty when the active profile carries nothing worth keeping', () => {
  const db = openDb(':memory:');
  db.prepare('INSERT INTO profiles (id, is_active, data) VALUES (?, 1, ?)').run(
    'p1',
    JSON.stringify({ id: 'p1', name: 'Old', department: 'men', age: null, heightCm: null, weightKg: null, proportions: '' }),
  );

  backfillBody(db);

  expect(getBody(db)).toEqual(EMPTY_BODY);
});
