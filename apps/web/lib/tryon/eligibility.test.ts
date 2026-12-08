import { buildLook } from '@stilindex/core';
import { makeOwned, makeProduct, profile } from '@stilindex/core/testing';
import { expect, it } from 'vitest';
import { tryOnPlan } from './eligibility';

const crawled = (category: 'top' | 'bottom' | 'footwear', url: string) =>
  ({ kind: 'product', item: makeProduct({ id: `kappahl:${category}`, storeId: 'kappahl', category, source: 'crawl', imageUrl: url, title: `A ${category}` }), locked: false }) as const;

it('plans a crawled look with product links in dressing order', () => {
  const look = buildLook({ bottom: crawled('bottom', 'https://static.kappahl.com/b.jpg'), top: crawled('top', 'https://static.kappahl.com/t.jpg') }, profile, 'built');
  expect(tryOnPlan(look)).toEqual({
    ok: true,
    pieces: [
      { category: 'top', title: 'A top', image: { kind: 'product', id: 'kappahl:top', url: 'https://static.kappahl.com/t.jpg' } },
      { category: 'bottom', title: 'A bottom', image: { kind: 'product', id: 'kappahl:bottom', url: 'https://static.kappahl.com/b.jpg' } },
    ],
  });
});

it('includes owned pieces by id', () => {
  const look = buildLook({ top: crawled('top', 'https://static.kappahl.com/t.jpg'), footwear: { kind: 'owned', item: makeOwned({ id: 'owned:boots', title: 'My boots' }), locked: true } }, profile, 'built');
  const plan = tryOnPlan(look);
  expect(plan.ok && plan.pieces[1]).toEqual({ category: 'footwear', title: 'My boots', image: { kind: 'owned', id: 'owned:boots' } });
});

it('refuses a look with any sample product', () => {
  const look = buildLook({
    top: crawled('top', 'https://static.kappahl.com/t.jpg'),
    bottom: { kind: 'product', item: makeProduct({ category: 'bottom', source: 'sample' }), locked: false },
  }, profile, 'built');
  expect(tryOnPlan(look)).toEqual({ ok: false, reason: 'sample' });
});

it('refuses an empty look', () => {
  expect(tryOnPlan(buildLook({}, profile, 'built'))).toEqual({ ok: false, reason: 'empty' });
});
