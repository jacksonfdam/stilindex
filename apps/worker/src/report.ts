import type { RunnerStatus } from '@stilindex/core';

/** The crawl backends as a short text report, for the run script and the terminal. */
export function formatBackendReport(statuses: RunnerStatus[]): string {
  const lines = statuses.map((status) =>
    status.available ? `  ✓ ${status.id}${status.version ? ` ${status.version}` : ''}` : `  ✗ ${status.id}: ${status.reason}`,
  );
  if (!statuses.some((status) => status.available)) {
    lines.push('', 'No crawl backend is available yet. The app works on sample looks; crawling needs one of the backends above.');
  }
  return ['Crawl backends:', ...lines].join('\n');
}
