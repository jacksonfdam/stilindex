import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';
import { openDb, type Db } from './connection';
import { cancelQueuedJobs, claimNextJob, enqueueJob, failStaleJobs, finishJob, hasActiveJob, hasRunningJob, isJobRunning, latestJobs, renewLease, updateJobProgress } from './jobs';
import { beat } from './worker-state';

const listing = { kind: 'listing', storeId: 'hm', department: 'men', depth: 'shallow' } as const;

let file: string;
let db: Db;
beforeEach(() => {
  file = join(mkdtempSync(join(tmpdir(), 'stilindex-jobs-')), 'a.db');
  db = openDb(file);
});

it('keeps one active listing job per store', () => {
  const first = enqueueJob(db, listing);
  const again = enqueueJob(db, { ...listing, depth: 'deep' });
  expect(first.created).toBe(true);
  expect(first.job).toMatchObject({ status: 'queued', storeId: 'hm', pagesDone: 0, itemsFound: 0, runner: null });
  expect(again).toEqual({ job: first.job, created: false });
  expect(enqueueJob(db, { ...listing, storeId: 'kappahl' }).created).toBe(true);
});

it('lets a store be crawled again once its job has finished', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db);
  finishJob(db, job.id, { status: 'done', message: 'ok' });
  expect(enqueueJob(db, listing).created).toBe(true);
});

it('hands each job to one claimer only, oldest first', () => {
  const a = enqueueJob(db, listing, new Date('2026-12-05T10:00:00Z')).job;
  const b = enqueueJob(db, { ...listing, storeId: 'kappahl' }, new Date('2026-12-05T10:00:01Z')).job;
  const second = openDb(file);
  const claimed = claimNextJob(db);
  expect(claimed).toMatchObject({ id: a.id, status: 'running' });
  expect(claimed?.startedAt).not.toBeNull();
  expect(claimNextJob(second)?.id).toBe(b.id);
  expect(claimNextJob(db)).toBeNull();
  second.close();
});

it('records progress and the outcome', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db);
  updateJobProgress(db, job.id, { pagesDone: 2, itemsFound: 72, runner: 'agent-browser' });
  finishJob(db, job.id, { status: 'blocked', message: 'The store answered with a challenge page.' });
  expect(latestJobs(db)[0]).toMatchObject({
    status: 'blocked', pagesDone: 2, itemsFound: 72, runner: 'agent-browser', message: 'The store answered with a challenge page.',
  });
  expect(latestJobs(db)[0]?.finishedAt).not.toBeNull();
});

it('does not let a finished job be finished again', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db);
  finishJob(db, job.id, { status: 'done', message: 'first' });
  finishJob(db, job.id, { status: 'failed', message: 'second' });
  expect(latestJobs(db)[0]).toMatchObject({ status: 'done', message: 'first' });
});

it('cuts an over-long message instead of failing', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db);
  finishJob(db, job.id, { status: 'failed', message: 'x'.repeat(2000) });
  expect(latestJobs(db)[0]?.message.length).toBeLessThanOrEqual(500);
});

it('fails a running job once its lease has run out, and only then', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db, new Date('2026-12-05T10:00:00Z'));
  expect(failStaleJobs(db, new Date('2026-12-05T10:00:10Z'))).toBe(0);
  expect(hasActiveJob(db)).toBe(true);
  expect(failStaleJobs(db, new Date('2026-12-05T10:01:00Z'))).toBe(1);
  expect(latestJobs(db)[0]).toMatchObject({ id: job.id, status: 'failed', message: 'The crawl worker stopped before this finished.' });
  expect(hasActiveJob(db)).toBe(false);
});

it('keeps a job alive while its worker renews the lease, even if another worker starts', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db, new Date('2026-12-05T10:00:00Z'));
  renewLease(db, job.id, new Date('2026-12-05T10:00:15Z'));
  renewLease(db, job.id, new Date('2026-12-05T10:00:30Z'));
  expect(failStaleJobs(db, new Date('2026-12-05T10:00:40Z'))).toBe(0);
  expect(latestJobs(db)[0]?.status).toBe('running');
});

it('fails the job of a worker that was killed and restarted at once, once its lease runs out', () => {
  enqueueJob(db, listing);
  claimNextJob(db, new Date('2026-12-05T10:00:00Z'));
  beat(db, [], new Date('2026-12-05T10:00:05Z'));
  // The new worker is alive and beating, but nobody renews the old job.
  beat(db, [], new Date('2026-12-05T10:00:30Z'));
  expect(failStaleJobs(db, new Date('2026-12-05T10:00:30Z'))).toBe(1);
});

it('leaves queued jobs waiting', () => {
  enqueueJob(db, listing);
  expect(failStaleJobs(db, new Date('2030-01-01T00:00:00Z'))).toBe(0);
  expect(latestJobs(db)[0]?.status).toBe('queued');
});

it('ignores a lease renewal for a job that has ended', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db);
  finishJob(db, job.id, { status: 'done', message: 'ok' });
  renewLease(db, job.id);
  expect(latestJobs(db)[0]?.status).toBe('done');
});

it('shows each store its active job, or else its most recent one', () => {
  const old = enqueueJob(db, listing, new Date('2026-12-05T09:00:00Z')).job;
  claimNextJob(db);
  finishJob(db, old.id, { status: 'done', message: 'ok' });
  const current = enqueueJob(db, listing, new Date('2026-12-05T10:00:00Z')).job;
  expect(latestJobs(db).filter((job) => job.storeId === 'hm').map((job) => job.id)).toEqual([current.id]);
});

it('rejects a detail job with more than five products or with ids that are not product ids', () => {
  expect(() => enqueueJob(db, { ...listing, kind: 'detail', productIds: Array(6).fill('hm:1') })).toThrow();
  expect(() => enqueueJob(db, { ...listing, kind: 'detail', productIds: ['owned:1'] })).toThrow();
  expect(enqueueJob(db, { ...listing, kind: 'detail', productIds: ['hm:1', 'hm:2'] }).job.productIds).toEqual(['hm:1', 'hm:2']);
});

it('allows several detail jobs for one store', () => {
  expect(enqueueJob(db, { ...listing, kind: 'detail', productIds: ['hm:1'] }).created).toBe(true);
  expect(enqueueJob(db, { ...listing, kind: 'detail', productIds: ['hm:2'] }).created).toBe(true);
});

it('tells a worker when it no longer owns its job', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db, new Date('2026-12-05T10:00:00Z'));
  expect(renewLease(db, job.id, new Date('2026-12-05T10:00:05Z'))).toBe(true);
  expect(isJobRunning(db, job.id)).toBe(true);
  failStaleJobs(db, new Date('2026-12-05T10:05:00Z'));
  expect(renewLease(db, job.id, new Date('2026-12-05T10:05:01Z'))).toBe(false);
  expect(isJobRunning(db, job.id)).toBe(false);
  expect(finishJob(db, job.id, { status: 'done', message: 'late' })).toBe(false);
  expect(latestJobs(db)[0]?.message).toBe('The crawl worker stopped before this finished.');
});

it('does not reap the job a worker says it is still running', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db, new Date('2026-12-05T10:00:00Z'));
  expect(failStaleJobs(db, new Date('2026-12-05T10:05:00Z'), { except: job.id })).toBe(0);
  expect(isJobRunning(db, job.id)).toBe(true);
});

it('cancels waiting jobs and leaves running ones alone', () => {
  const { job: running } = enqueueJob(db, listing);
  claimNextJob(db);
  const { job: waiting } = enqueueJob(db, { ...listing, storeId: 'kappahl' });
  expect(cancelQueuedJobs(db, 'Cancelled.')).toBe(1);
  expect(hasRunningJob(db)).toBe(true);
  const jobs = latestJobs(db);
  expect(jobs.find((job) => job.id === waiting.id)).toMatchObject({ status: 'failed', message: 'Cancelled.' });
  expect(jobs.find((job) => job.id === running.id)?.status).toBe('running');
});
