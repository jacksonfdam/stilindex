import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beat, failStaleJobs, openDb } from '@stilindex/db';
import { PARSERS, createRunners, detectRunners, realLoadRobots, type CrawlDeps } from '@stilindex/parsers';
import type { RunnerStatus } from '@stilindex/core';
import { readEnv } from './env';
import { log } from './log';
import { processNextJob } from './loop';

/** How often the worker says it is alive. The web app calls it offline after three missed beats. */
const HEARTBEAT_MS = 5_000;
const HEARTBEAT_MAX_AGE_MS = 15_000;
const IDLE_WAIT_MS = 1_000;
/** Backends can appear while the worker runs (a key added, a binary installed). */
const REDETECT_MS = 60_000;

const here = dirname(fileURLToPath(import.meta.url));
const workerRoot = resolve(here, '..');
const repoRoot = resolve(workerRoot, '../..');

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function main(): Promise<void> {
  const env = readEnv(process.env);
  for (const warning of env.warnings) log('warn', warning);

  const db = openDb();
  const runners = createRunners(env.values, {
    agentBrowserBin: resolve(workerRoot, 'node_modules/.bin/agent-browser'),
    browserUseScript: resolve(repoRoot, 'workers/browser-use/extract.py'),
  });

  let statuses: RunnerStatus[] = await detectRunners(runners);
  for (const status of statuses) {
    log('info', status.available ? 'backend available' : 'backend unavailable', {
      runner: status.id,
      version: status.version,
      reason: status.reason,
    });
  }

  // A previous worker may have died mid-crawl. Its jobs are failed before this one says it is alive.
  const stale = failStaleJobs(db, HEARTBEAT_MAX_AGE_MS);
  if (stale > 0) log('warn', 'failed jobs left running by a previous worker', { jobs: stale });
  beat(db, statuses);

  const heartbeat = setInterval(() => beat(db, statuses), HEARTBEAT_MS);
  const redetect = setInterval(() => {
    void detectRunners(runners).then((next) => {
      statuses = next;
    });
  }, REDETECT_MS);

  const stop = new AbortController();
  let signals = 0;
  const onSignal = (): void => {
    signals += 1;
    if (signals > 1) process.exit(1);
    log('info', 'stopping after the current request');
    stop.abort();
  };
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
