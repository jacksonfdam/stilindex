import { expect, it } from 'vitest';
import type { PageResult } from '../types';
import { detectBlock } from './block';

const page = (status: number | null, html: string): PageResult => ({
  url: 'https://www2.hm.com/x', finalUrl: 'https://www2.hm.com/x', status, html, runner: 'agent-browser', fetchedAt: '2026-12-05T10:00:00.000Z',
});

const listing = `<html><body>${'<article><a href="/p/1">Jeans</a><span>299 kr</span></article>'.repeat(12)}</body></html>`;

it.each([
  [401, 'The store answered 401.'],
  [403, 'The store answered 403.'],
  [429, 'The store answered 429.'],
  [503, 'The store answered 503.'],
])('treats status %i as blocked', (status, reason) => {
  expect(detectBlock(page(status, listing))).toEqual({ blocked: true, reason });
});

it('sees a challenge page served with status 200 or with no status at all', () => {
  const html = `<html><body><h1>Pardon Our Interruption</h1><div id="px-captcha"></div><a href="/help">Help</a>${' '.repeat(3000)}</body></html>`;
  expect(detectBlock(page(200, html))).toMatchObject({ blocked: true, reason: expect.stringContaining('challenge') });
  expect(detectBlock(page(null, html)).blocked).toBe(true);
});

it('does not mistake a listing that loads a captcha script for a block', () => {
  expect(detectBlock(page(200, listing.replace('</body>', '<script src="/recaptcha.js"></script></body>')))).toEqual({ blocked: false });
});

it('treats a near-empty page as blocked', () => {
  expect(detectBlock(page(200, '<html><body></body></html>'))).toMatchObject({ blocked: true, reason: expect.stringContaining('empty') });
});

it('lets an ordinary page through', () => {
  expect(detectBlock(page(200, listing))).toEqual({ blocked: false });
  expect(detectBlock(page(null, listing))).toEqual({ blocked: false });
});
