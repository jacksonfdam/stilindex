import { STORES, STORE_IDS, type CrawlJob, type RunnerId, type RunnerStatus, type StoreId } from '@stilindex/core';
import { crawledStores, hasActiveJob, latestJobs, readWorkerState, type CatalogMode } from '@stilindex/db';
import { PARSERS } from '@stilindex/parsers';
import type { Context } from './context';

/** The worker beats every five seconds; three missed beats and it counts as offline. */
export const WORKER_MAX_AGE_MS = 15_000;

export interface StoreCrawlStatus {
  storeId: StoreId;
  name: string;
  /** Whether this store's pages were looked at when its parser was written. */
  inspection: 'inspected' | 'uninspected';
  preferredRunners: RunnerId[];
  /** The backend a crawl started now would use, or null when none is available. */
  runner: RunnerId | null;
  /** The store's waiting or running crawl, or else its most recent one. */
  job: CrawlJob | null;
  crawledCount: number;
  lastCrawledAt: string | null;
}

export interface CrawlStatus {
  mode: CatalogMode;
  worker: { online: boolean; runners: RunnerStatus[] };
  /** True while any job is waiting or running. */
  active: boolean;
  stores: StoreCrawlStatus[];
  /** Recent sizes-and-stock checks. */
  detailJobs: CrawlJob[];
}

/** The same choice the worker makes: the first preferred backend that is available, else any available one. */
function runnerFor(preferred: RunnerId[], runners: RunnerStatus[]): RunnerId | null {
  const available = runners.filter((runner) => runner.available).map((runner) => runner.id);
  return preferred.find((id) => available.includes(id)) ?? available[0] ?? null;
}

/** Everything the Stores page shows: the worker, the backends, and each store's crawl. */
export function crawlStatus(ctx: Pick<Context, 'db' | 'mode'>, now: Date = new Date()): CrawlStatus {
  const worker = readWorkerState(ctx.db, WORKER_MAX_AGE_MS, now);
  const jobs = latestJobs(ctx.db, now);
  const crawled = new Map(crawledStores(ctx.db).map((entry) => [entry.storeId, entry]));

  return {
    mode: ctx.mode,
    worker: { online: worker.online, runners: worker.online ? worker.runners : [] },
    active: hasActiveJob(ctx.db),
    detailJobs: jobs.filter((job) => job.kind === 'detail'),
    stores: STORE_IDS.map((storeId) => {
      const parser = PARSERS[storeId];
      return {
        storeId,
        name: STORES[storeId].name,
        inspection: parser.inspection,
        preferredRunners: parser.preferredRunners,
        runner: worker.online ? runnerFor(parser.preferredRunners, worker.runners) : null,
        job: jobs.find((job) => job.kind === 'listing' && job.storeId === storeId) ?? null,
        crawledCount: crawled.get(storeId)?.count ?? 0,
        lastCrawledAt: crawled.get(storeId)?.lastFetchedAt ?? null,
      };
    }),
  };
}
