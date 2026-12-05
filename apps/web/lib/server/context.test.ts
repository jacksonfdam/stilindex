import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeProduct } from '@stilindex/core/testing';
import { beat, deleteCrawled, deleteProfile, listProfiles, upsertProducts } from '@stilindex/db';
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

it('reuses the parsed catalog until the database changes', () => {
  const first = getContext();
  expect(getContext().catalog).toBe(first.catalog);

  upsertProducts(first.db, [makeProduct({ id: 'zalando:crawled-1', source: 'crawl' })]);
  const afterWrite = getContext();
  expect(afterWrite.mode).toBe('live');
  expect(afterWrite.catalog.map((product) => product.id)).toEqual(['zalando:crawled-1']);

  deleteCrawled(first.db);
  expect(getContext().mode).toBe('sample');
  expect(getContext().catalog.length).toBe(first.catalog.length);
});

it('keeps the parsed catalog across worker heartbeats', () => {
  const first = getContext();
  beat(first.db, []);
  beat(first.db, []);
  expect(getContext().catalog).toBe(first.catalog);
});
