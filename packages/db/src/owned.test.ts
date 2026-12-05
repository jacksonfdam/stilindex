import { makeOwned } from '@stilindex/core/testing';
import { expect, it } from 'vitest';
import { openDb } from './connection';
import { addOwned, deleteOwned, getOwned, listOwned } from './owned';

it('adds, lists, reads and deletes owned items', () => {
  const db = openDb(':memory:');
  const item = makeOwned({ id: 'owned:1' });
  addOwned(db, item);
  expect(listOwned(db)).toEqual([item]);
  expect(getOwned(db, 'owned:1')).toEqual(item);
  expect(getOwned(db, 'owned:2')).toBeNull();
  expect(deleteOwned(db, 'owned:1')).toEqual(item);
  expect(deleteOwned(db, 'owned:1')).toBeNull();
  expect(listOwned(db)).toEqual([]);
});

it('rejects an owned item with a malformed id', () => {
  const db = openDb(':memory:');
  expect(() => addOwned(db, makeOwned({ id: 'zalando:1' }))).toThrow();
});
