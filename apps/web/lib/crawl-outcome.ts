import type { CrawlJob } from '@stilindex/core';

export interface JobOutcome {
  tone: 'ok' | 'warning';
  label: string;
}

/**
 * How a finished crawl reads on the Stores page. A store crawl that read no
 * products is a warning even when it finished cleanly (for example when
 * robots.txt disallows every category page): a green tick next to an empty
 * result would read as success.
 */
export function jobOutcome(job: Pick<CrawlJob, 'kind' | 'status' | 'itemsFound'>): JobOutcome {
  if (job.status === 'blocked') return { tone: 'warning', label: 'Blocked by the store.' };
  if (job.status !== 'done') return { tone: 'warning', label: 'Failed.' };
  if (job.kind === 'listing' && job.itemsFound === 0) return { tone: 'warning', label: 'Nothing read.' };
  return { tone: 'ok', label: 'Done.' };
}
