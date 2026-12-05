import { readFileSync } from 'node:fs';
import { makeProduct } from '@stilindex/core/testing';
import type { RunnerStatus } from '@stilindex/core';
import { activeCatalog, catalogMode, enqueueJob, failStaleJobs, getProducts, latestJobs, openDb, upsertProducts, type Db } from '@stilindex/db';
import { PARSERS, RunnerError, makeGenericParser, type BrowserRunner, type CrawlDeps, type PageResult, type RetailerParser } from '@stilindex/parsers';
import { beforeEach, expect, it } from 'vitest';
import { processNextJob, type LoopDeps } from './loop';

const fixture = (name: string) => readFileSync(new URL(`../../../packages/parsers/src/fixtures/${name}`, import.meta.url), 'utf8');
const TEES = 'https://www.boozt.com/se/en/men/t-shirts';
const listing = { kind: 'listing', storeId: 'boozt', department: 'men', depth: 'shallow' } as const;

const parser = (over: Partial<RetailerParser> = {}): RetailerParser => ({
  ...makeGenericParser({ storeId: 'boozt', preferredRunners: ['agent-browser'] }),
  listingUrls: (_department, category) => (category === 'top' ? [TEES] : []),
  ...over,
});

const runner = (answer: (url: string) => string | Error | { status: number; html: string }): BrowserRunner => ({
  id: 'agent-browser',
  capabilities: { html: true, structured: false },
  detect: async () => ({ id: 'agent-browser', available: true, reason: '', version: null }),
  async fetchHtml(url): Promise<PageResult> {
    const canned = answer(url);
    if (canned instanceof Error) throw canned;
    const { status, html } = typeof canned === 'string' ? { status: null, html: canned } : canned;
    return { url, finalUrl: url, status, html, runner: 'agent-browser', fetchedAt: '2026-12-05T10:00:00.000Z' };
  },
});

const crawlDeps: CrawlDeps = { loadRobots: async () => ({ kind: 'none' }), sleep: async () => undefined, now: () => new Date('2026-12-05T10:00:00.000Z') };
const available: RunnerStatus[] = [{ id: 'agent-browser', available: true, reason: '', version: '0.45.0' }];

let db: Db;
beforeEach(() => {
  db = openDb(':memory:');
});

const deps = (over: Partial<LoopDeps> = {}): LoopDeps => ({
  db,
  runners: [runner(() => fixture('generic-listing-jsonld.html'))],
  statuses: available,
  parsers: { ...PARSERS, boozt: parser() },
  crawlDeps,
  env: {},
  log: () => undefined,
  ...over,
});

it('is idle when nothing is queued', async () => {
  expect(await processNextJob(deps())).toBe('idle');
});

it('crawls a store and puts its products in the catalog', async () => {
  upsertProducts(db, [makeProduct({ id: 'boozt:sample-1', storeId: 'boozt', source: 'sample' })]);
  enqueueJob(db, listing);
  expect(await processNextJob(deps())).toBe('processed');

  expect(latestJobs(db)[0]).toMatchObject({ status: 'done', runner: 'agent-browser', pagesDone: 1, itemsFound: 4, message: 'Read 4 products from 1 page.' });
  expect(catalogMode(db)).toBe('live');
  expect(activeCatalog(db).map((product) => product.title).sort()).toEqual([
    'Sample Generic Tee 1', 'Sample Generic Tee 2', 'Sample Generic Tee 3', 'Sample Generic Tee 4',
  ]);
});

it('reports a blocked crawl and leaves the store’s earlier crawl in place', async () => {
  upsertProducts(db, [makeProduct({ id: 'boozt:earlier', storeId: 'boozt', source: 'crawl' })]);
  enqueueJob(db, listing);
  await processNextJob(deps({ runners: [runner(() => ({ status: 403, html: '' }))] }));

  expect(latestJobs(db)[0]).toMatchObject({ status: 'blocked', message: 'The store answered 403.' });
  expect(activeCatalog(db).map((product) => product.id)).toEqual(['boozt:earlier']);
});

it('fails the job with the reason when no backend is available', async () => {
  enqueueJob(db, listing);
  await processNextJob(deps({ statuses: [{ id: 'agent-browser', available: false, reason: 'Not installed. Add it with "pnpm add agent-browser".', version: null }] }));
  expect(latestJobs(db)[0]).toMatchObject({
    status: 'failed', message: 'No browser backend is available. Not installed. Add it with "pnpm add agent-browser".',
  });
});

it('survives a backend that throws, and goes on to the next job', async () => {
  enqueueJob(db, listing);
  enqueueJob(db, { ...listing, storeId: 'hm' });
  const flaky = deps({
    runners: [runner(() => new RunnerError('timeout', 'agent-browser did not finish within 45 s.'))],
    parsers: { ...PARSERS, boozt: parser(), hm: { ...parser(), storeId: 'hm', listingUrls: () => [] } },
  });
  expect(await processNextJob(flaky)).toBe('processed');
  expect(await processNextJob(flaky)).toBe('processed');
  const jobs = latestJobs(db);
  expect(jobs.find((job) => job.storeId === 'boozt')).toMatchObject({ status: 'failed', message: 'agent-browser did not finish within 45 s.' });
  expect(jobs.find((job) => job.storeId === 'hm')).toMatchObject({ status: 'done', message: 'This store has nothing in that department.' });
});

it('turns an unexpected exception into a failed job instead of crashing', async () => {
  enqueueJob(db, listing);
  const broken = parser({ parseListing: () => { throw new TypeError('layout changed'); } });
  expect(await processNextJob(deps({ parsers: { ...PARSERS, boozt: broken } }))).toBe('processed');
  expect(latestJobs(db)[0]).toMatchObject({ status: 'failed', message: 'Unexpected error: layout changed' });
});

it('says the worker was stopped when the crawl is aborted', async () => {
  enqueueJob(db, listing);
  await processNextJob(deps({ signal: AbortSignal.abort() }));
  expect(latestJobs(db)[0]).toMatchObject({ status: 'failed', message: 'The crawl worker was stopped.' });
});

it('reads product details for a detail job', async () => {
  const product = makeProduct({ id: 'boozt:p1', storeId: 'boozt', source: 'crawl', productUrl: 'https://www.boozt.com/se/en/sample/p1' });
  upsertProducts(db, [product]);
  enqueueJob(db, { ...listing, kind: 'detail', productIds: ['boozt:p1', 'boozt:gone'] });
  const detailPage = `<html><body><a href="/">home</a><p>299 kr 299 kr 299 kr</p><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'x', gtin13: '7300000000011', offers: { price: '299', priceCurrency: 'SEK', availability: 'https://schema.org/OutOfStock' } })}</script></body></html>`;
  await processNextJob(deps({ runners: [runner(() => detailPage)] }));

  expect(latestJobs(db)[0]).toMatchObject({ kind: 'detail', status: 'done', message: 'Checked 1 product.' });
  expect(getProducts(db, ['boozt:p1'])[0]).toMatchObject({ inStock: false, gtin: '7300000000011', detailFetchedAt: '2026-12-05T10:00:00.000Z' });
});

it('does not pick a structured-only backend for a store whose pages must be discovered', async () => {
  enqueueJob(db, listing);
  const structuredOnly: BrowserRunner = {
    id: 'browser-use',
    capabilities: { html: false, structured: true },
    detect: async () => ({ id: 'browser-use', available: true, reason: '', version: null }),
    extractStructured: async () => { throw new Error('must not be used'); },
  };
  const generic = makeGenericParser({ storeId: 'boozt', preferredRunners: ['browser-use', 'agent-browser'] });
  await processNextJob(deps({
    runners: [structuredOnly, runner(() => fixture('generic-entry.html'))],
    statuses: [{ id: 'browser-use', available: true, reason: '', version: null }, ...available],
    parsers: { ...PARSERS, boozt: generic },
  }));
  expect(latestJobs(db)[0]?.runner).toBe('agent-browser');
});

it('writes nothing when its job is taken away mid-crawl', async () => {
  upsertProducts(db, [makeProduct({ id: 'boozt:earlier', storeId: 'boozt', source: 'crawl' })]);
  enqueueJob(db, listing);
  const lines: string[] = [];
  // While the page is being read, the job's lease is declared expired (as after a long sleep).
  const reaping = runner(() => {
    failStaleJobs(db, new Date('2030-01-01T00:00:00Z'));
    return fixture('generic-listing-jsonld.html');
  });
  await processNextJob(deps({ runners: [reaping], log: (_level, message) => void lines.push(message) }));

  expect(activeCatalog(db).map((product) => product.id)).toEqual(['boozt:earlier']);
  expect(latestJobs(db)[0]).toMatchObject({ status: 'failed', message: 'The crawl worker stopped before this finished.' });
  expect(lines).toContain('job lost');
});
