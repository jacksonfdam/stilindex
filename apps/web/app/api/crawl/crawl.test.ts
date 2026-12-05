import { makeProduct } from '@stilindex/core/testing';
import { claimNextJob, enqueueJob, finishJob, latestJobs, replaceStoreCrawl } from '@stilindex/db';
import { describe, expect, it } from 'vitest';
import { getContext } from '@/lib/server/context';
import { refusalFor } from '@/lib/server/guard';
import { jsonRequest, withTempDataDir } from '@/tests/temp-data-dir';
import { POST as RESET } from './reset/route';
import { GET, POST } from './route';

withTempDataDir();

const post = (body: unknown) => POST(jsonRequest('POST', body, 'http://127.0.0.1/api/crawl'));

describe('/api/crawl', () => {
  it('reports status', async () => {
    const res = await GET(new Request('http://127.0.0.1/api/crawl'));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ mode: 'sample', active: false, worker: { online: false } });
  });

  it('queues one crawl per store, for the active profile’s department', async () => {
    const first = await post({ storeId: 'hm', depth: 'shallow' });
    expect(first.status).toBe(202);
    const created = await first.json();
    expect(created).toMatchObject({ created: true, job: { storeId: 'hm', depth: 'shallow', status: 'queued', kind: 'listing', department: getContext().profile.department } });

    const again = await (await post({ storeId: 'hm', depth: 'deep' })).json();
    expect(again).toMatchObject({ created: false, job: { id: created.job.id } });
  });

  it.each([
    ['an unknown store', { storeId: 'amazon', depth: 'shallow' }],
    ['an unknown depth', { storeId: 'hm', depth: 'everything' }],
    ['a missing depth', { storeId: 'hm' }],
  ])('rejects %s', async (_label, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_input');
  });

  it('refuses to reset while a crawl is running, and deletes nothing', async () => {
    const { db } = getContext();
    replaceStoreCrawl(db, 'kappahl', [makeProduct({ id: 'kappahl:a', storeId: 'kappahl', source: 'crawl' })]);
    claimNextJob(db);
    const res = await RESET(jsonRequest('POST', {}, 'http://127.0.0.1/api/crawl/reset'));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatchObject({ code: 'crawl_active', message: 'A crawl is running. Wait for it to finish before resetting.' });
    expect(getContext().mode).toBe('live');
  });

  it('resets to samples once nothing is active', async () => {
    const { db } = getContext();
    const running = latestJobs(db).find((job) => job.status === 'running')!;
    finishJob(db, running.id, { status: 'done', message: 'ok' });
    expect((await RESET(jsonRequest('POST', {}, 'http://127.0.0.1/api/crawl/reset'))).status).toBe(204);
    expect(getContext().mode).toBe('sample');
  });

  it('is behind the same guard as every other write', () => {
    const headers = new Headers({ host: '127.0.0.1:3000', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' });
    expect(refusalFor({ method: 'POST', headers })).toMatchObject({ code: 'cross_site' });
  });
});

describe('a crawl whose worker died', () => {
  it('is reported failed, and no longer blocks a reset', async () => {
    const { db } = getContext();
    const { job } = enqueueJob(db, { kind: 'listing', storeId: 'lindex', department: 'men', depth: 'shallow' });
    claimNextJob(db, new Date('2026-12-05T09:00:00.000Z'));

    const status = await (await GET(new Request('http://127.0.0.1/api/crawl'))).json();
    expect(status.stores.find((store: { storeId: string }) => store.storeId === 'lindex').job).toMatchObject({
      id: job.id, status: 'failed', message: 'The crawl worker stopped before this finished.',
    });
    expect(status.active).toBe(false);
    expect((await RESET(jsonRequest('POST', {}, 'http://127.0.0.1/api/crawl/reset'))).status).toBe(204);
  });
});

describe('reset with a crawl that is only waiting', () => {
  it('cancels the waiting crawl and resets', async () => {
    const { db } = getContext();
    replaceStoreCrawl(db, 'carlings', [makeProduct({ id: 'carlings:a', storeId: 'carlings', source: 'crawl' })]);
    const { job } = enqueueJob(db, { kind: 'listing', storeId: 'carlings', department: 'men', depth: 'shallow' });
    expect((await RESET(jsonRequest('POST', {}, 'http://127.0.0.1/api/crawl/reset'))).status).toBe(204);
    expect(getContext().mode).toBe('sample');
    const status = await (await GET(new Request('http://127.0.0.1/api/crawl'))).json();
    expect(status.stores.find((store: { storeId: string }) => store.storeId === 'carlings').job).toMatchObject({
      id: job.id, status: 'failed', message: 'Cancelled: the catalog was reset to samples.',
    });
    expect(status.running).toBe(false);
  });
});
