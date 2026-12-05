import { STORES, STORE_IDS, type CrawlJob, type RunnerId, type RunnerStatus, type StoreId } from '@stilindex/core';
import { crawledStores, hasActiveJob, hasRunningJob, latestJobs, readWorkerState, type CatalogMode } from '@stilindex/db';
import { PARSERS, chooseRunnerId, needsDiscovery } from '@stilindex/parsers';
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
  /** True while a job is being worked on; resetting is refused only then. */
  running: boolean;
  stores: StoreCrawlStatus[];
  /** Recent sizes-and-stock checks. */
  detailJobs: CrawlJob[];
}

/** Everything the Stores page shows: the worker, the backends, and each store's crawl. */
export function crawlStatus(ctx: Pick<Context, 'db' | 'mode' | 'profile'>, now: Date = new Date()): CrawlStatus {
  const worker = readWorkerState(ctx.db, WORKER_MAX_AGE_MS, now);
  const jobs = latestJobs(ctx.db, now);
  const crawled = new Map(crawledStores(ctx.db).map((entry) => [entry.storeId, entry]));

  return {
    mode: ctx.mode,
    worker: { online: worker.online, runners: worker.online ? worker.runners : [] },
    active: hasActiveJob(ctx.db),
    running: hasRunningJob(ctx.db),
    detailJobs: jobs.filter((job) => job.kind === 'detail'),
    stores: STORE_IDS.map((storeId) => {
      const parser = PARSERS[storeId];
      return {
        storeId,
        name: STORES[storeId].name,
        inspection: parser.inspection,
        preferredRunners: parser.preferredRunners,
        // The same choice the worker makes for a crawl of the active profile's department.
        runner: worker.online
          ? chooseRunnerId(parser.preferredRunners, worker.runners, { needsHtml: needsDiscovery(parser, ctx.profile.department) })
          : null,
        job: jobs.find((job) => job.kind === 'listing' && job.storeId === storeId) ?? null,
        crawledCount: crawled.get(storeId)?.count ?? 0,
        lastCrawledAt: crawled.get(storeId)?.lastFetchedAt ?? null,
      };
    }),
  };
}
