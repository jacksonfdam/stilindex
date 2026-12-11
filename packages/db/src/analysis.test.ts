import type { StyleReport } from '@stilindex/core';
import { expect, it } from 'vitest';
import { getAnalysisRun, saveAnalysisRun, latestAnalysisRun } from './analysis';
import { openDb } from './connection';

const report = (score: number): StyleReport => ({
  scoreOutof100: score,
  styleDirection: { title: 'Modern Classic', summary: '' },
  facePresence: [],
  hair: { recommended: [], avoid: [] },
  grooming: [],
  silhouettes: { recommended: [], avoid: [] },
  palette: { neutrals: [], accents: [] },
  accessories: { recommended: [], avoid: [] },
  strengths: [],
  focusAreas: [],
  goldenRule: '',
});

it('returns null with no runs', () => {
  expect(latestAnalysisRun(openDb(':memory:'))).toBeNull();
});

it('saves a run and reads it back parsed', () => {
  const db = openDb(':memory:');
  const id = saveAnalysisRun(db, report(80));
  const latest = latestAnalysisRun(db);
  expect(latest?.id).toBe(id);
  expect(latest?.report).toEqual(report(80));
});

it('reads a run back by id', () => {
  const db = openDb(':memory:');
  const id = saveAnalysisRun(db, report(85));
  expect(getAnalysisRun(db, id)?.report.scoreOutof100).toBe(85);
  expect(getAnalysisRun(db, 'missing')).toBeNull();
});

it('returns the newest run', () => {
  const db = openDb(':memory:');
  saveAnalysisRun(db, report(70));
  const second = saveAnalysisRun(db, report(90));
  const latest = latestAnalysisRun(db);
  expect(latest?.id).toBe(second);
  expect(latest?.report.scoreOutof100).toBe(90);
});
