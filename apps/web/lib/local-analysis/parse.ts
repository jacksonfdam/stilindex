import { StyleReportSchema, type StyleReport } from '@stilindex/core';

/** Parses a model's raw text into a validated report, or reports failure. */
export function parseReport(raw: string): { ok: true; report: StyleReport } | { ok: false } {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false };
  }
  const parsed = StyleReportSchema.safeParse(value);
  return parsed.success ? { ok: true, report: parsed.data } : { ok: false };
}
