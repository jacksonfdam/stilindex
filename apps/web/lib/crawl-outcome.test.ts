import { describe, expect, it } from 'vitest';
import { jobOutcome } from './crawl-outcome';

const job = (over: { kind?: 'listing' | 'detail'; status: 'done' | 'blocked' | 'failed'; itemsFound?: number }) => ({
  kind: over.kind ?? 'listing',
  status: over.status,
  itemsFound: over.itemsFound ?? 0,
});

describe('jobOutcome', () => {
  it('calls a store crawl that read products done', () => {
    expect(jobOutcome(job({ status: 'done', itemsFound: 196 }))).toEqual({ tone: 'ok', label: 'Done.' });
  });

  it('warns when a store crawl finished without reading a single product', () => {
    // Boozt: robots.txt disallowed every category page, so the job ended "done" with 0 products.
    expect(jobOutcome(job({ status: 'done', itemsFound: 0 }))).toEqual({ tone: 'warning', label: 'Nothing read.' });
  });

  it('keeps a size and stock check done even when no page stated sizes', () => {
    expect(jobOutcome(job({ kind: 'detail', status: 'done', itemsFound: 0 }))).toEqual({ tone: 'ok', label: 'Done.' });
  });

  it('names refusals and failures', () => {
    expect(jobOutcome(job({ status: 'blocked' }))).toEqual({ tone: 'warning', label: 'Blocked by the store.' });
    expect(jobOutcome(job({ status: 'failed' }))).toEqual({ tone: 'warning', label: 'Failed.' });
  });
});
