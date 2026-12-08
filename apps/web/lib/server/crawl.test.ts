import { makeProduct } from '@stilindex/core/testing';
import { beat, claimNextJob, enqueueJob, finishJob, replaceStoreCrawl } from '@stilindex/db';
import { expect, it } from 'vitest';
import { withTempDataDir } from '@/tests/temp-data-dir';
import { getContext } from './context';
import { crawlStatus } from './crawl';

withTempDataDir();

const NOW = new Date('2026-12-05T10:00:05.000Z');
const agentBrowser = { id: 'agent-browser' as const, available: true, reason: '', version: '0.45.0' };
const noObscura = { id: 'obscura' as const, available: false, reason: 'Not on PATH.', version: null };

it('describes a fresh install: samples, worker offline, eleven stores, no jobs', () => {
  const status = crawlStatus(getContext(), NOW);
  expect(status.mode).toBe('sample');
  expect(status.worker).toEqual({ online: false, runners: [] });
  expect(status.active).toBe(false);
  expect(status.stores).toHaveLength(11);
  expect(status.stores.filter((store) => store.inspection === 'inspected').map((store) => store.storeId).sort()).toEqual(['ginatricot', 'hm', 'kappahl', 'lindex', 'zalando']);
  expect(status.stores.every((store) => store.job === null && store.runner === null && store.crawledCount === 0 && store.lastCrawledAt === null)).toBe(true);
  expect(status.stores.find((store) => store.storeId === 'hm')).toMatchObject({ name: 'H&M', preferredRunners: ['cloudflare', 'agent-browser', 'obscura'] });
});

it('names the backend each store would use once the worker reports in', () => {
  const { db } = getContext();
  beat(db, [agentBrowser, noObscura], new Date('2026-12-05T10:00:00.000Z'));
  const status = crawlStatus(getContext(), NOW);
  expect(status.worker).toEqual({ online: true, runners: [agentBrowser, noObscura] });
  expect(status.stores.every((store) => store.runner === 'agent-browser')).toBe(true);

  const later = crawlStatus(getContext(), new Date('2026-12-05T10:05:00.000Z'));
  expect(later.worker.online).toBe(false);
  expect(later.stores.every((store) => store.runner === null)).toBe(true);
});

it('shows a store’s job and what was crawled', () => {
  const { db } = getContext();
  const { job } = enqueueJob(db, { kind: 'listing', storeId: 'hm', department: 'men', depth: 'shallow' });
  expect(crawlStatus(getContext(), NOW)).toMatchObject({ active: true });
  expect(crawlStatus(getContext(), NOW).stores.find((store) => store.storeId === 'hm')?.job).toMatchObject({ id: job.id, status: 'queued' });

  claimNextJob(db);
  replaceStoreCrawl(db, 'hm', [makeProduct({ id: 'hm:a', storeId: 'hm', source: 'crawl' }), makeProduct({ id: 'hm:b', storeId: 'hm', source: 'crawl' })]);
  finishJob(db, job.id, { status: 'done', message: 'Read 2 products from 1 page.' });

  const status = crawlStatus(getContext(), NOW);
  expect(status).toMatchObject({ mode: 'live', active: false });
  expect(status.stores.find((store) => store.storeId === 'hm')).toMatchObject({
    crawledCount: 2, lastCrawledAt: '2026-12-05T00:00:00.000Z', job: { status: 'done', message: 'Read 2 products from 1 page.' },
  });
});

it('names an HTML backend for a store whose pages must be discovered', () => {
  const { db } = getContext();
  beat(db, [{ id: 'browser-use', available: true, reason: '', version: null }, agentBrowser], new Date('2026-12-05T10:00:00.000Z'));
  const status = crawlStatus(getContext(), NOW);
  // Boozt prefers browser-use over agent-browser, but its category pages must be found by reading its home page.
  expect(status.stores.find((store) => store.storeId === 'boozt')?.runner).toBe('agent-browser');
});
