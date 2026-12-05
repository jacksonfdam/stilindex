import { randomUUID } from 'node:crypto';
import {
  CrawlJobSchema,
  MAX_JOB_MESSAGE,
  STORE_IDS,
  type CrawlDepth,
  type CrawlJob,
  type Department,
  type RunnerId,
  type StoreId,
} from '@stilindex/core';
import { transaction, type Db } from './connection';
import { readRows } from './report';

/** What a running job is told when its worker disappears. */
export const WORKER_STOPPED_MESSAGE = 'The crawl worker stopped before this finished.';

const DETAIL_JOBS_SHOWN_FOR_MS = 60 * 60 * 1000;

/**
 * How long a claim on a running job lasts without renewal. The worker renews
 * every few seconds; a job whose lease runs out belonged to a worker that died.
 */
export const JOB_LEASE_MS = 20_000;

const leaseFrom = (now: Date): string => new Date(now.getTime() + JOB_LEASE_MS).toISOString();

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
    leaseUntil: null,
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
      const claimed: CrawlJob = { ...next, status: 'running', startedAt: now.toISOString(), leaseUntil: leaseFrom(now) };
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

/**
 * Ends a running job with its outcome. A job that has already ended keeps its
 * first outcome; the return value says whether this call recorded one.
 */
export function finishJob(
  db: Db,
  id: string,
  result: { status: 'done' | 'blocked' | 'failed'; message: string },
  now: Date = new Date(),
): boolean {
  return transaction(
    db,
    () => {
      const job = getJob(db, id);
      if (job?.status !== 'running') return false;
      writeJob(db, {
        ...job,
        status: result.status,
        message: result.message.slice(0, MAX_JOB_MESSAGE),
        finishedAt: now.toISOString(),
        leaseUntil: null,
      });
      return true;
    },
    { immediate: true },
  );
}

/**
 * Extends the claim on a running job. Returns false when the job is no longer
 * running: its worker has lost it and must stop and write nothing.
 */
export function renewLease(db: Db, id: string, now: Date = new Date()): boolean {
  return transaction(
    db,
    () => {
      const job = getJob(db, id);
      if (job?.status !== 'running') return false;
      writeJob(db, { ...job, leaseUntil: leaseFrom(now) });
      return true;
    },
    { immediate: true },
  );
}

/** True while the job is still running, so its worker may still write its results. */
export function isJobRunning(db: Db, id: string): boolean {
  return getJob(db, id)?.status === 'running';
}

/**
 * Fails every running job whose lease has run out, so a worker that died
 * mid-crawl does not leave its job running forever, even when a new worker
 * started straight away. Returns how many jobs were failed.
 */
export function failStaleJobs(db: Db, now: Date = new Date(), options: { except?: string | null } = {}): number {
  return transaction(
    db,
    () => {
      const running = readJobs(db.prepare("SELECT id, data FROM crawl_jobs WHERE status = 'running'").all());
      const stale = running.filter(
        (job) => job.id !== options.except && (job.leaseUntil === null || Date.parse(job.leaseUntil) < now.getTime()),
      );
      for (const job of stale) {
        writeJob(db, { ...job, status: 'failed', message: WORKER_STOPPED_MESSAGE, finishedAt: now.toISOString(), leaseUntil: null });
      }
      return stale.length;
    },
    { immediate: true },
  );
}

/**
 * The jobs worth showing: for each store its active listing job, or else its
 * most recent one, plus the detail jobs of the last hour. Newest first.
 * A few indexed queries, so a long job history costs nothing.
 */
export function latestJobs(db: Db, now: Date = new Date()): CrawlJob[] {
  const perStore = db.prepare(
    `SELECT id, data FROM crawl_jobs WHERE kind = 'listing' AND store_id = ?
     ORDER BY (status IN ('queued', 'running')) DESC, created_at DESC, rowid DESC LIMIT 1`,
  );
  const listing = STORE_IDS.flatMap((storeId) => readJobs(perStore.all(storeId)));
  const since = new Date(now.getTime() - DETAIL_JOBS_SHOWN_FOR_MS).toISOString();
  const details = readJobs(
    db.prepare("SELECT id, data FROM crawl_jobs WHERE kind = 'detail' AND created_at >= ? ORDER BY created_at DESC").all(since),
  );
  return [...listing, ...details].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Ends every waiting job without running it. Returns how many. */
export function cancelQueuedJobs(db: Db, message: string, now: Date = new Date()): number {
  return transaction(
    db,
    () => {
      const queued = readJobs(db.prepare("SELECT id, data FROM crawl_jobs WHERE status = 'queued'").all());
      for (const job of queued) {
        writeJob(db, { ...job, status: 'failed', message: message.slice(0, MAX_JOB_MESSAGE), finishedAt: now.toISOString() });
      }
      return queued.length;
    },
    { immediate: true },
  );
}

/** True while a job is being worked on (not merely waiting). */
export function hasRunningJob(db: Db): boolean {
  return db.prepare("SELECT 1 FROM crawl_jobs WHERE status = 'running' LIMIT 1").get() !== undefined;
}

/** True while any job is waiting or running. */
export function hasActiveJob(db: Db): boolean {
  return db.prepare("SELECT 1 FROM crawl_jobs WHERE status IN ('queued', 'running') LIMIT 1").get() !== undefined;
}
