import { makeOwned, makeProduct } from '@stilindex/core/testing';
import { addOwned, latestJobs, replaceStoreCrawl } from '@stilindex/db';
import { describe, expect, it } from 'vitest';
import { getContext } from '@/lib/server/context';
import { jsonRequest, withTempDataDir } from '@/tests/temp-data-dir';
import { POST } from './route';

withTempDataDir();

const post = (body: unknown) => POST(jsonRequest('POST', body, 'http://127.0.0.1/api/looks/detail'));
const crawled = (id: string, storeId: 'hm' | 'kappahl') => makeProduct({ id: `${storeId}:${id}`, storeId, source: 'crawl' });

describe('POST /api/looks/detail', () => {
  it('has nothing to check while the catalog is samples', async () => {
    const sample = getContext().catalog[0]!;
    const res = await post({ pieceIds: [sample.id] });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatchObject({ code: 'sample_mode', message: 'Sizes and stock can be checked once a store has been crawled.' });
  });

  it('queues one check per store, skipping owned and unknown pieces', async () => {
    const { db } = getContext();
    replaceStoreCrawl(db, 'hm', [crawled('a', 'hm'), crawled('b', 'hm')]);
    replaceStoreCrawl(db, 'kappahl', [crawled('c', 'kappahl')]);
    addOwned(db, makeOwned({ id: 'owned:boots' }));

    const res = await post({ pieceIds: ['hm:a', 'kappahl:c', 'hm:b', 'owned:boots', 'hm:gone'] });
    expect(res.status).toBe(202);
    const body = await res.json();
    expect(body.skipped).toBe(2);
    expect(body.jobs.map((job: { storeId: string; productIds: string[]; kind: string }) => [job.kind, job.storeId, job.productIds])).toEqual([
      ['detail', 'hm', ['hm:a', 'hm:b']],
      ['detail', 'kappahl', ['kappahl:c']],
    ]);
    expect(latestJobs(db).filter((job) => job.kind === 'detail')).toHaveLength(2);
  });

  it('queues nothing when no piece can be checked', async () => {
    const res = await post({ pieceIds: ['owned:boots'] });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ jobs: [], skipped: 1 });
  });

  it.each([
    ['too many pieces', { pieceIds: Array(6).fill('hm:a') }],
    ['a junk id', { pieceIds: ['<script>'] }],
    ['a missing list', {}],
  ])('rejects %s', async (_label, body) => {
    expect((await post(body)).status).toBe(400);
  });
});
