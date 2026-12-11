import { coerceStyleReport, type StyleReport } from '@stilindex/core';

/** Pulls the first JSON object out of text that may wrap it in prose or code fences. */
function extractJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end <= start) return undefined;
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}

/**
 * Parses a model's raw text into a validated report, or reports failure.
 * Tolerant of partial output and prose/code-fence wrapping: missing sections
 * are filled and malformed entries dropped, so a report is rejected only when
 * no usable style direction can be recovered.
 */
export function parseReport(raw: string): { ok: true; report: StyleReport } | { ok: false } {
  const report = coerceStyleReport(extractJson(raw));
  return report ? { ok: true, report } : { ok: false };
}
