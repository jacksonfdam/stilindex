import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deleteProfile, listProfiles } from '@stilindex/db';
import { beforeAll, expect, it, vi } from 'vitest';
import { getContext } from './context';

beforeAll(() => {
  vi.stubEnv('STILINDEX_DATA_DIR', mkdtempSync(join(tmpdir(), 'stilindex-web-')));
});

it('seeds on first use and returns the sample catalog with filtered candidates', () => {
  const ctx = getContext();
  expect(ctx.mode).toBe('sample');
  expect(ctx.profile.name).toBe('Dark streetwear');
  expect(ctx.catalog.length).toBeGreaterThanOrEqual(84);
  expect(ctx.candidates.length).toBeGreaterThan(0);
  expect(ctx.candidates.length).toBeLessThan(ctx.catalog.length);
  expect(ctx.owned).toEqual([]);
});

it('reuses one database handle', () => {
  expect(getContext().db).toBe(getContext().db);
});

it('recovers an active profile if none is marked active', () => {
  const { db } = getContext();
  db.exec('UPDATE profiles SET is_active = 0');
  expect(getContext().profile.name).toBe('Dark streetwear');
  expect(listProfiles(db)).toHaveLength(1);
  expect(() => deleteProfile(db, getContext().profile.id)).toThrow();
});
