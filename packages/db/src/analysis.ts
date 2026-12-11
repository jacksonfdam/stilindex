import { randomUUID } from 'node:crypto';
import { StyleReportSchema, type StyleReport } from '@stilindex/core';
import type { Db } from './connection';

export interface AnalysisRun {
  id: string;
  report: StyleReport;
  createdAt: string;
}

/** Stores one photo analysis report and returns its id. The photo is never stored. */
export function saveAnalysisRun(db: Db, report: StyleReport): string {
  const id = randomUUID();
  db.prepare('INSERT INTO analysis_runs (id, report, created_at) VALUES (?, ?, ?)').run(
    id,
    JSON.stringify(StyleReportSchema.parse(report)),
    new Date().toISOString(),
  );
  return id;
}

const toRun = (row: { id: string; report: string; created_at: string } | undefined): AnalysisRun | null =>
  row ? { id: row.id, report: StyleReportSchema.parse(JSON.parse(row.report)), createdAt: row.created_at } : null;

/** The most recent analysis run, re-parsed, or null when none has been saved. */
export function latestAnalysisRun(db: Db): AnalysisRun | null {
  return toRun(
    db.prepare('SELECT id, report, created_at FROM analysis_runs ORDER BY rowid DESC LIMIT 1').get() as
      | { id: string; report: string; created_at: string }
      | undefined,
  );
}

/** One analysis run by id, re-parsed, or null when the id is unknown. */
export function getAnalysisRun(db: Db, id: string): AnalysisRun | null {
  return toRun(
    db.prepare('SELECT id, report, created_at FROM analysis_runs WHERE id = ?').get(id) as
      | { id: string; report: string; created_at: string }
      | undefined,
  );
}
