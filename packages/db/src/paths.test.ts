import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { openDb } from './connection';
import { resolveDataDir } from './paths';

afterEach(() => vi.unstubAllEnvs());

it('prefers STILINDEX_DATA_DIR', () => {
  vi.stubEnv('STILINDEX_DATA_DIR', '/tmp/stil');
  expect(resolveDataDir()).toBe('/tmp/stil');
});

it('otherwise finds the data directory beside the workspace file', () => {
  vi.stubEnv('STILINDEX_DATA_DIR', '');
  expect(resolveDataDir()).toMatch(/[\\/]data$/);
});

it('creates the data directory and a database file that survives reopening', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'stilindex-')), 'nested', 'data');
  vi.stubEnv('STILINDEX_DATA_DIR', dir);
  const db = openDb();
  db.exec("INSERT INTO owned_items (id, data) VALUES ('owned:x', '{}')");
  db.close();
  const reopened = openDb();
  expect(reopened.prepare('SELECT count(*) AS n FROM owned_items').get()).toEqual({ n: 1 });
  reopened.close();
});
