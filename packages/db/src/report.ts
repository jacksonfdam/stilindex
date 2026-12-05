import type { ZodType } from 'zod';

/** A stored row that could not be used and was left out of a result. */
export interface DroppedRow {
  table: string;
  id: string;
  reason: string;
}

type Listener = (info: DroppedRow) => void;

const listeners = new Set<Listener>();

/**
 * Subscribes to rows being dropped on read. Until someone subscribes, each
 * drop is written to the console: a tightened schema must never empty the
 * catalog, or replace a profile, without leaving a trace.
 * Returns a function that unsubscribes.
 */
export function onDroppedRow(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function reportDroppedRow(info: DroppedRow): void {
  if (listeners.size === 0) {
    console.warn(`[stilindex] skipped ${info.table} row ${info.id}: ${info.reason}`);
    return;
  }
  for (const listener of listeners) listener(info);
}

interface StoredRow {
  id: string;
  data: string;
}

/**
 * Parses and validates stored rows. A row that is not valid JSON or no longer
 * fits the schema is reported and left out, so one bad row cannot break a page.
 */
export function readRows<T>(table: string, rows: unknown[], schema: ZodType<T>): T[] {
  return (rows as StoredRow[]).flatMap((row) => {
    let value: unknown;
    try {
      value = JSON.parse(row.data);
    } catch {
      reportDroppedRow({ table, id: row.id, reason: 'not valid JSON' });
      return [];
    }
    const parsed = schema.safeParse(value);
    if (parsed.success) return [parsed.data];
    const issue = parsed.error.issues[0];
    reportDroppedRow({ table, id: row.id, reason: `${issue?.path.join('.') ?? ''}: ${issue?.message ?? 'invalid'}` });
    return [];
  });
}
