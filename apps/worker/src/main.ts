import { join } from 'node:path';
import { beat, failStaleJobs, openDb, renewLease, resolveDataDir } from '@stilindex/db';
import { PARSERS, createRunners, detectRunners, realLoadRobots, type CrawlDeps } from '@stilindex/parsers';
import type { RunnerStatus } from '@stilindex/core';
import { readEnv } from './env';
import { log } from './log';
import { runnerPaths } from './paths';
import { createStopHandler } from './signals';
import { processNextJob } from './loop';
import { savePagesTo } from './save-pages';

/** How often the worker says it is alive. The web app calls it offline after three missed beats. */
const HEARTBEAT_MS = 5_000;
const IDLE_WAIT_MS = 1_000;
/** Backends can appear while the worker runs (a key added, a binary installed). */
const REDETECT_MS = 60_000;

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function main(): Promise<void> {
  const env = readEnv(process.env);
  for (const warning of env.warnings) log('warn', warning);

  const db = openDb();
  const pagesDir = env.values.STILINDEX_SAVE_PAGES === '1' ? join(resolveDataDir(), 'pages') : null;
  if (pagesDir) log('warn', 'saving every page the crawl reads, for studying store layouts', { folder: pagesDir });
  const runners = createRunners(env.values, runnerPaths()).map((runner) => (pagesDir ? savePagesTo(runner, pagesDir, log) : runner));

  let statuses: RunnerStatus[] = await detectRunners(runners);
  for (const status of statuses) {
    log('info', status.available ? 'backend available' : 'backend unavailable', {
      runner: status.id,
      version: status.version,
      reason: status.reason,
    });
  }

  let currentJob: string | null = null;
  const reapStale = (): void => {
    // A worker that died mid-crawl leaves its job running; once the job's lease runs out it is failed here.
    // This worker's own job is renewed first and spared, so waking from sleep cannot reap it.
    if (currentJob) renewLease(db, currentJob);
    const stale = failStaleJobs(db, new Date(), { except: currentJob });
    if (stale > 0) log('warn', 'failed jobs left running by a worker that stopped', { jobs: stale });
  };
  reapStale();
  beat(db, statuses);

  const heartbeat = setInterval(() => {
    try {
      beat(db, statuses);
      reapStale();
    } catch (error) {
      // A busy database must not take the worker down; the next beat tries again.
      log('warn', 'heartbeat failed', { reason: error instanceof Error ? error.message : String(error) });
    }
  }, HEARTBEAT_MS);
  const redetect = setInterval(() => {
    void detectRunners(runners).then((next) => {
      statuses = next;
    });
  }, REDETECT_MS);

  const stop = new AbortController();
  const onSignal = createStopHandler({
    stop: () => {
      log('info', 'stopping after the current request');
      stop.abort();
    },
    force: () => process.exit(1),
  });
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  const crawlDeps: CrawlDeps = { loadRobots: realLoadRobots(fetch), sleep, now: () => new Date() };
  log('info', 'worker ready');

  while (!stop.signal.aborted) {
    const result = await processNextJob({
      db,
      runners,
      statuses,
      parsers: PARSERS,
      crawlDeps,
      env: env.values,
      log,
      signal: stop.signal,
      onJob: (jobId) => {
        currentJob = jobId;
      },
    });
    if (result === 'idle') await sleep(IDLE_WAIT_MS);
  }

  clearInterval(heartbeat);
  clearInterval(redetect);
  db.close();
  log('info', 'worker stopped');
}

main().catch((error: unknown) => {
  log('error', 'worker crashed', { reason: error instanceof Error ? error.message : String(error) });
  process.exit(1);
});
