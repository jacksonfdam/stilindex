import type { CrawlJob, RunnerStatus, StoreId } from '@stilindex/core';
import {
  applyProductDetails,
  claimNextJob,
  finishJob,
  getProducts,
  renewLease,
  replaceStoreCrawl,
  updateJobProgress,
  type Db,
} from '@stilindex/db';
import {
  crawlStore,
  defaultLimits,
  needsDiscovery,
  pickRunner,
  readProductDetails,
  type BrowserRunner,
  type CrawlDeps,
  type RetailerParser,
} from '@stilindex/parsers';
import type { Log } from './log';

export interface LoopDeps {
  db: Db;
  runners: BrowserRunner[];
  /** Which backends are usable right now. */
  statuses: RunnerStatus[];
  parsers: Record<StoreId, RetailerParser>;
  crawlDeps: CrawlDeps;
  env: Record<string, string | undefined>;
  log: Log;
  /** Aborted when the worker is asked to stop. */
  signal?: AbortSignal;
}

const STOPPED = 'The crawl worker was stopped.';

/** How often a running job's lease is renewed; well inside the lease length. */
const LEASE_RENEW_MS = 5_000;

type Outcome = { status: 'done' | 'blocked' | 'failed'; message: string };

async function runListing(job: CrawlJob, parser: RetailerParser, runner: BrowserRunner, deps: LoopDeps): Promise<Outcome> {
  const outcome = await crawlStore({
    parser,
    runner,
    department: job.department,
    limits: defaultLimits(job.depth, deps.env),
    deps: deps.crawlDeps,
    signal: deps.signal,
    onProgress: (progress) => updateJobProgress(deps.db, job.id, { ...progress, runner: runner.id }),
  });

  // Only a crawl that finished replaces what the store had. A blocked or failed
  // crawl leaves the previous products where they are.
  if (outcome.status === 'done' && outcome.products.length > 0) {
    replaceStoreCrawl(deps.db, job.storeId, outcome.products);
  }
  updateJobProgress(deps.db, job.id, { pagesDone: outcome.pagesDone, itemsFound: outcome.products.length, runner: runner.id });
  return outcome;
}

async function runDetail(job: CrawlJob, parser: RetailerParser, runner: BrowserRunner, deps: LoopDeps): Promise<Outcome> {
  const products = getProducts(deps.db, job.productIds).filter(
    (product) => product.source === 'crawl' && product.storeId === job.storeId,
  );
  if (products.length === 0) return { status: 'done', message: 'None of these products are in the catalog any more.' };

  const result = await readProductDetails({
    parser,
    runner,
    products,
    limits: defaultLimits(job.depth, deps.env),
    deps: deps.crawlDeps,
    signal: deps.signal,
  });
  applyProductDetails(deps.db, result.details, deps.crawlDeps.now());
  updateJobProgress(deps.db, job.id, { pagesDone: result.details.length, itemsFound: result.details.length, runner: runner.id });
  return result;
}

/**
 * Takes one waiting job and runs it to an outcome. Whatever happens inside
 * (no backend, a refusal, a crash in a parser) ends as a finished job with a
 * reason, and the function returns normally so the worker moves on.
 */
export async function processNextJob(deps: LoopDeps): Promise<'idle' | 'processed'> {
  const job = claimNextJob(deps.db, deps.crawlDeps.now());
  if (!job) return 'idle';

  const fields = { jobId: job.id, storeId: job.storeId, kind: job.kind };
  // Keeps the claim alive while the job runs; if this process dies, the lease runs out.
  const renewal = setInterval(() => renewLease(deps.db, job.id), LEASE_RENEW_MS);
  renewal.unref();
  let outcome: Outcome;
  try {
    const parser = deps.parsers[job.storeId];
    const needsHtml = job.kind === 'detail' || needsDiscovery(parser, job.department);
    const runner = pickRunner(parser.preferredRunners, deps.statuses, deps.runners, { needsHtml });
    if (!runner) {
      const why = deps.statuses.find((status) => status.id === parser.preferredRunners[0])?.reason ?? '';
      outcome = { status: 'failed', message: `No browser backend is available. ${why}`.trim() };
    } else {
      updateJobProgress(deps.db, job.id, { pagesDone: 0, itemsFound: 0, runner: runner.id });
      deps.log('info', 'job started', { ...fields, runner: runner.id });
      outcome = job.kind === 'listing' ? await runListing(job, parser, runner, deps) : await runDetail(job, parser, runner, deps);
    }
  } catch (error) {
    outcome = { status: 'failed', message: `Unexpected error: ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    clearInterval(renewal);
  }

  if (deps.signal?.aborted && outcome.status !== 'done') outcome = { status: 'failed', message: STOPPED };
  finishJob(deps.db, job.id, outcome, deps.crawlDeps.now());
  deps.log(outcome.status === 'done' ? 'info' : 'warn', 'job finished', { ...fields, status: outcome.status, outcome: outcome.message });
  return 'processed';
}
