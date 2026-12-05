import { randomUUID } from 'node:crypto';
import {
  CrawlJobSchema,
  MAX_JOB_MESSAGE,
  type CrawlDepth,
  type CrawlJob,
  type Department,
  type RunnerId,
  type StoreId,
} from '@stilindex/core';
import { transaction, type Db } from './connection';
import { readRows } from './report';
import { readWorkerState } from './worker-state';

/** What a running job is told when its worker disappears. */
export const WORKER_STOPPED_MESSAGE = 'The crawl worker stopped before this finished.';

const DETAIL_JOBS_SHOWN_FOR_MS = 60 * 60 * 1000;

const readJobs = (rows: unknown[]): CrawlJob[] => readRows('crawl_jobs', rows, CrawlJobSchema);

function writeJob(db: Db, job: CrawlJob): void {
  const valid = CrawlJobSchema.parse(job);
  db.prepare(
    `INSERT INTO crawl_jobs (id, kind, store_id, status, created_at, data) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET status = excluded.status, data = excluded.data`,
  ).run(valid.id, valid.kind, valid.storeId, valid.status, valid.createdAt, JSON.stringify(valid));
}

function getJob(db: Db, id: string): CrawlJob | null {
  return readJobs(db.prepare('SELECT id, data FROM crawl_jobs WHERE id = ?').all(id))[0] ?? null;
}

export interface EnqueueInput {
  kind: CrawlJob['kind'];
  storeId: StoreId;
  department: Department;
  depth: CrawlDepth;
  productIds?: string[];
}

/**
 * Asks for a crawl. A store has at most one listing job waiting or running:
 * asking again returns that job with `created: false` instead of queueing a
 * second crawl of the same store.
 */
export function enqueueJob(db: Db, input: EnqueueInput, now: Date = new Date()): { job: CrawlJob; created: boolean } {
  const job = CrawlJobSchema.parse({
    id: randomUUID(),
    kind: input.kind,
    storeId: input.storeId,
    department: input.department,
    depth: input.depth,
    productIds: input.productIds ?? [],
    status: 'queued',
    runner: null,
    pagesDone: 0,
    itemsFound: 0,
    message: '',
    createdAt: now.toISOString(),
    startedAt: null,
    finishedAt: null,
  });

  return transaction(
    db,
    () => {
      if (job.kind === 'listing') {
        const active = readJobs(
          db
            .prepare(
              "SELECT id, data FROM crawl_jobs WHERE kind = 'listing' AND store_id = ? AND status IN ('queued', 'running')",
            )
            .all(job.storeId),
        )[0];
        if (active) return { job: active, created: false };
      }
      writeJob(db, job);
      return { job, created: true };
    },
    { immediate: true },
  );
}

/** Takes the oldest waiting job and marks it running. No two callers ever get the same job. */
export function claimNextJob(db: Db, now: Date = new Date()): CrawlJob | null {
  return transaction(
    db,
    () => {
      const next = readJobs(
        db.prepare("SELECT id, data FROM crawl_jobs WHERE status = 'queued' ORDER BY created_at, rowid LIMIT 1").all(),
      )[0];
      if (!next) return null;
      const claimed: CrawlJob = { ...next, status: 'running', startedAt: now.toISOString() };
      writeJob(db, claimed);
      return claimed;
    },
    { immediate: true },
  );
}

/** Updates the counters of a running job. Ignored once the job has ended. */
export function updateJobProgress(
  db: Db,
  id: string,
  progress: { pagesDone: number; itemsFound: number; runner: RunnerId | null },
): void {
  transaction(
    db,
    () => {
      const job = getJob(db, id);
      if (job?.status === 'running') writeJob(db, { ...job, ...progress });
    },
    { immediate: true },
  );
}

/** Ends a running job with its outcome. A job that has already ended keeps its first outcome. */
export function finishJob(
  db: Db,
  id: string,
  result: { status: 'done' | 'blocked' | 'failed'; message: string },
  now: Date = new Date(),
): void {
  transaction(
    db,
    () => {
      const job = getJob(db, id);
      if (job?.status !== 'running') return;
      writeJob(db, {
        ...job,
        status: result.status,
        message: result.message.slice(0, MAX_JOB_MESSAGE),
        finishedAt: now.toISOString(),
      });
    },
    { immediate: true },
  );
}

/**
 * Fails every running job when the worker has stopped sending heartbeats, so
 * a worker that died mid-crawl does not leave its job running forever.
 * Returns how many jobs were failed.
 */
export function failStaleJobs(db: Db, heartbeatMaxAgeMs: number, now: Date = new Date()): number {
  return transaction(
    db,
    () => {
      if (readWorkerState(db, heartbeatMaxAgeMs, now).online) return 0;
      const running = readJobs(db.prepare("SELECT id, data FROM crawl_jobs WHERE status = 'running'").all());
      for (const job of running) {
        writeJob(db, { ...job, status: 'failed', message: WORKER_STOPPED_MESSAGE, finishedAt: now.toISOString() });
      }
      return running.length;
    },
    { immediate: true },
  );
}

const isActive = (job: CrawlJob): boolean => job.status === 'queued' || job.status === 'running';

/**
 * The jobs worth showing: for each store its active listing job, or else its
 * most recent one, plus the detail jobs of the last hour. Newest first.
 */
export function latestJobs(db: Db, now: Date = new Date()): CrawlJob[] {
  const all = readJobs(db.prepare('SELECT id, data FROM crawl_jobs ORDER BY created_at DESC, rowid DESC').all());

  const listingByStore = new Map<StoreId, CrawlJob>();
  for (const job of all) {
    if (job.kind !== 'listing') continue;
    const shown = listingByStore.get(job.storeId);
    if (!shown || (isActive(job) && !isActive(shown))) listingByStore.set(job.storeId, job);
  }

  const since = now.getTime() - DETAIL_JOBS_SHOWN_FOR_MS;
  const details = all.filter((job) => job.kind === 'detail' && Date.parse(job.createdAt) >= since);

  return [...listingByStore.values(), ...details].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** True while any job is waiting or running. */
export function hasActiveJob(db: Db): boolean {
  return db.prepare("SELECT 1 FROM crawl_jobs WHERE status IN ('queued', 'running') LIMIT 1").get() !== undefined;
}
