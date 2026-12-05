import { readFileSync } from 'node:fs';
import { makeProduct } from '@stilindex/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { crawlStore, defaultLimits, readProductDetails, realLoadRobots, type CrawlDeps, type CrawlLimits } from './crawl';
import { makeGenericParser } from './retailers/generic';
import { RunnerError, type BrowserRunner, type PageResult, type RetailerParser } from './types';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const TEES = 'https://www.boozt.com/se/en/men/t-shirts';
const JEANS = 'https://www.boozt.com/se/en/men/jeans';
const HOME = 'https://www.boozt.com/se/en';
const CHALLENGE = `<html><body><h1>Pardon Our Interruption</h1><div id="px-captcha"></div>${' '.repeat(3000)}</body></html>`;

let fetched: string[];
let slept: number[];
let progress: { pagesDone: number; itemsFound: number }[];
beforeEach(() => {
  fetched = [];
  slept = [];
  progress = [];
});

type Canned = string | Error | { status: number; html: string };

const htmlRunner = (pages: Record<string, Canned>): BrowserRunner => ({
  id: 'agent-browser',
  capabilities: { html: true, structured: false },
  detect: async () => ({ id: 'agent-browser', available: true, reason: '', version: null }),
  async fetchHtml(url): Promise<PageResult> {
    fetched.push(url);
    const canned = pages[url];
    if (canned instanceof Error) throw canned;
    if (canned === undefined) throw new RunnerError('exit', `no canned page for ${url}`);
    const { status, html } = typeof canned === 'string' ? { status: null, html: canned } : canned;
    return { url, finalUrl: url, status, html, runner: 'agent-browser', fetchedAt: '2026-12-05T10:00:00.000Z' };
  },
});

const parser = (over: Partial<RetailerParser> = {}): RetailerParser => ({
  ...makeGenericParser({ storeId: 'boozt', preferredRunners: ['agent-browser'] }),
  listingUrls: (_department, category) => (category === 'top' ? [TEES] : category === 'bottom' ? [JEANS] : []),
  ...over,
});

const deps = (robots: Awaited<ReturnType<CrawlDeps['loadRobots']>> = { kind: 'none' }): CrawlDeps => ({
  loadRobots: async () => robots,
  sleep: async (ms) => void slept.push(ms),
  now: () => new Date('2026-12-05T10:00:00.000Z'),
});

const limits = (over: Partial<CrawlLimits> = {}): CrawlLimits => ({ delayMs: 3000, pagesPerListing: 2, maxPages: 30, timeoutMs: 1000, ...over });

const PAGES: Record<string, string> = {
  [TEES]: fixture('generic-listing-jsonld.html'),
  [`${TEES}?page=2`]: fixture('generic-listing-embedded.html'),
  [JEANS]: fixture('generic-listing-embedded.html'),
};

const crawl = (over: Partial<Parameters<typeof crawlStore>[0]> = {}) =>
  crawlStore({
    parser: parser(),
    runner: htmlRunner(PAGES),
    department: 'men',
    limits: limits(),
    deps: deps(),
    onProgress: (p) => void progress.push(p),
    ...over,
  });

describe('crawlStore', () => {
  it('reads listings page by page, pacing itself, and reports what it read', async () => {
    const outcome = await crawl();
    expect(fetched).toEqual([TEES, `${TEES}?page=2`, JEANS]);
    expect(outcome).toMatchObject({ status: 'done', pagesDone: 3, message: 'Read 9 products from 3 pages.' });
    expect(outcome.products).toHaveLength(9);
    expect(outcome.products.every((product) => product.source === 'crawl' && product.storeId === 'boozt')).toBe(true);
    expect(new Set(outcome.products.map((product) => product.id)).size).toBe(9);
    expect(slept).toEqual([3000, 3000]);
    expect(progress.at(-1)).toEqual({ pagesDone: 3, itemsFound: 9 });
    expect(outcome.products.find((product) => product.title === 'Sample Generic Tee 1')).toMatchObject({ category: 'top', department: 'men' });
  });

  it('reports a challenge page as blocked, with its reason, and keeps what it already read', async () => {
    const outcome = await crawl({ runner: htmlRunner({ ...PAGES, [`${TEES}?page=2`]: { status: 200, html: CHALLENGE } }) });
    expect(outcome.status).toBe('blocked');
    expect(outcome.message).toContain('challenge');
    expect(outcome.products).toHaveLength(4);
    expect(fetched).toEqual([TEES, `${TEES}?page=2`]);
  });

  it('reports a refusal status as blocked', async () => {
    const outcome = await crawl({ runner: htmlRunner({ [TEES]: { status: 403, html: '<html></html>' } }) });
    expect(outcome).toMatchObject({ status: 'blocked', message: 'The store answered 403.', products: [] });
  });

  it('crawls nothing when robots.txt cannot be read', async () => {
    const outcome = await crawl({ deps: deps({ kind: 'unavailable', reason: 'status 503' }) });
    expect(outcome).toMatchObject({ status: 'blocked', message: 'robots.txt could not be read (status 503), so nothing was crawled.' });
    expect(fetched).toEqual([]);
  });

  it('skips what robots.txt disallows and says so', async () => {
    const outcome = await crawl({ deps: deps({ kind: 'rules', text: 'User-agent: *\nDisallow: /se/en/men/jeans' }) });
    expect(fetched).toEqual([TEES, `${TEES}?page=2`]);
    expect(outcome.status).toBe('done');
    expect(outcome.message).toContain('1 page was skipped because robots.txt disallows it.');
  });

  it('waits at least as long as robots.txt asks', async () => {
    await crawl({ deps: deps({ kind: 'rules', text: 'User-agent: *\nCrawl-delay: 5' }) });
    expect(slept).toEqual([5000, 5000]);
  });

  it('stops at the page limit', async () => {
    const outcome = await crawl({ limits: limits({ maxPages: 1 }) });
    expect(fetched).toEqual([TEES]);
    expect(outcome).toMatchObject({ status: 'done', pagesDone: 1 });
    expect(outcome.message).toContain('page limit');
  });

  it('says so when pages load but nothing can be read from them, which is not the same as blocked', async () => {
    const plain = fixture('generic-entry.html');
    const outcome = await crawl({ runner: htmlRunner({ [TEES]: plain, [JEANS]: plain }) });
    expect(outcome).toMatchObject({
      status: 'failed',
      message: 'The pages loaded, but no products could be read from them. The store\'s layout may have changed.',
      products: [],
    });
  });

  it('fails with the backend’s message when the first page cannot be fetched', async () => {
    const outcome = await crawl({ runner: htmlRunner({ [TEES]: new RunnerError('timeout', 'agent-browser did not finish within 45 s.') }) });
    expect(outcome).toMatchObject({ status: 'failed', message: 'agent-browser did not finish within 45 s.', products: [] });
  });

  it('keeps what it read when a later page fails', async () => {
    const outcome = await crawl({ runner: htmlRunner({ ...PAGES, [JEANS]: new Error('socket hang up') }) });
    expect(outcome.status).toBe('failed');
    expect(outcome.products).toHaveLength(9);
  });

  it('never follows a next page that leaves the store', async () => {
    await crawl({ parser: parser({ pageUrl: () => 'https://evil.example/next' }) });
    expect(fetched).toEqual([TEES, JEANS]);
  });

  it('stops before the next request when asked to', async () => {
    const outcome = await crawl({ signal: AbortSignal.abort() });
    expect(outcome).toMatchObject({ status: 'failed', message: 'Stopped.' });
    expect(fetched).toEqual([]);
  });

  it('finds category pages from the entry page when the parser does not know them', async () => {
    const listing = fixture('generic-listing-jsonld.html');
    const pages = {
      [HOME]: fixture('generic-entry.html'),
      'https://www.boozt.com/se/en/men/t-shirts': listing,
      'https://www.boozt.com/se/en/men/jackets': listing,
      'https://www.boozt.com/se/en/men/jeans': listing,
      'https://www.boozt.com/se/en/men/shoes': listing,
      'https://www.boozt.com/se/en/men/accessories': listing,
    };
    const outcome = await crawl({
      parser: makeGenericParser({ storeId: 'boozt', preferredRunners: ['agent-browser'] }),
      runner: htmlRunner(pages),
      limits: limits({ pagesPerListing: 1 }),
    });
    expect(fetched[0]).toBe(HOME);
    expect(fetched.slice(1).sort()).toEqual(Object.keys(pages).filter((url) => url !== HOME).sort());
    expect(fetched.some((url) => url.includes('women') || url.includes('elsewhere'))).toBe(false);
    expect(outcome.status).toBe('done');
  });

  it('is done, with nothing fetched, when the store has no pages for the department', async () => {
    const outcome = await crawl({ parser: parser({ listingUrls: () => [] }) });
    expect(outcome).toMatchObject({ status: 'done', message: 'This store has nothing in that department.', products: [] });
    expect(fetched).toEqual([]);
  });

  it('uses a structured backend, and rejects an answer that is not a list', async () => {
    const structured = (answer: unknown): BrowserRunner => ({
      id: 'browser-use',
      capabilities: { html: false, structured: true },
      detect: async () => ({ id: 'browser-use', available: true, reason: '', version: null }),
      extractStructured: async (url) => {
        fetched.push(url);
        return answer;
      },
    });
    const good = await crawl({
      runner: structured([{ title: 'Sample Tee', url: 'https://www.boozt.com/se/en/sample/tee-9', priceSEK: 199, imageUrl: 'https://www.boozt.com/img/9.jpg' }]),
    });
    expect(good.status).toBe('done');
    expect(good.products.map((product) => product.title)).toEqual(['Sample Tee']);

    const bad = await crawl({ runner: structured({ products: 'none' }) });
    expect(bad.status).toBe('failed');
  });
});

describe('crawlStore edge cases from review', () => {
  const generic = () => makeGenericParser({ storeId: 'boozt', preferredRunners: ['agent-browser'] });

  it('fails, rather than reporting an empty department, when no category page can be found', async () => {
    const outcome = await crawl({ parser: generic(), runner: htmlRunner({ [HOME]: '<html><body><a href="/se/en/help">Help</a><p>99 kr 199 kr 299 kr</p></body></html>' }) });
    expect(outcome).toMatchObject({ status: 'failed', message: "Could not find this store's category pages on its home page.", products: [] });
  });

  it('says so when robots.txt disallows the home page needed to find category pages', async () => {
    const outcome = await crawl({ parser: generic(), runner: htmlRunner({}), deps: deps({ kind: 'rules', text: 'User-agent: *\nDisallow: /se/en$' }) });
    expect(outcome).toMatchObject({ status: 'failed', message: "robots.txt disallows the store's home page, which is needed to find its category pages." });
    expect(fetched).toEqual([]);
  });

  it('reports a refusal seen by a structured backend as blocked', async () => {
    const structured: BrowserRunner = {
      id: 'cloudflare',
      capabilities: { html: false, structured: true },
      detect: async () => ({ id: 'cloudflare', available: true, reason: '', version: null }),
      extractStructured: async () => ({ refused: true, reason: 'The page said access was denied.', products: [] }),
    };
    expect(await crawl({ runner: structured })).toMatchObject({ status: 'blocked', message: 'The page said access was denied.' });
  });

  it('accepts a structured answer as an object with products', async () => {
    const structured: BrowserRunner = {
      id: 'cloudflare',
      capabilities: { html: false, structured: true },
      detect: async () => ({ id: 'cloudflare', available: true, reason: '', version: null }),
      extractStructured: async () => ({ refused: false, reason: null, products: [{ title: 'Sample Tee', url: 'https://www.boozt.com/se/en/sample/tee-9', priceSEK: 199, imageUrl: 'https://www.boozt.com/img/9.jpg' }] }),
    };
    expect((await crawl({ runner: structured })).products.map((product) => product.title)).toEqual(['Sample Tee']);
  });

  it('stops when the store redirects the browser to another host', async () => {
    const redirecting: BrowserRunner = {
      ...htmlRunner(PAGES),
      async fetchHtml(url) {
        fetched.push(url);
        return { url, finalUrl: 'https://login.example/consent', status: 200, html: PAGES[TEES]!, runner: 'agent-browser', fetchedAt: '2026-12-05T10:00:00.000Z' };
      },
    };
    const outcome = await crawl({ runner: redirecting });
    expect(outcome).toMatchObject({ status: 'blocked', products: [] });
    expect(outcome.message).toContain('login.example');
  });

  it('does not read a page the store redirected to when robots.txt disallows it', async () => {
    const redirecting: BrowserRunner = {
      ...htmlRunner(PAGES),
      async fetchHtml(url) {
        fetched.push(url);
        const finalUrl = url === TEES ? 'https://www.boozt.com/se/en/private/landing' : url;
        return { url, finalUrl, status: 200, html: PAGES[url] ?? PAGES[TEES]!, runner: 'agent-browser', fetchedAt: '2026-12-05T10:00:00.000Z' };
      },
    };
    const outcome = await crawl({ runner: redirecting, deps: deps({ kind: 'rules', text: 'User-agent: *\nDisallow: /se/en/private' }) });
    expect(outcome.products.every((product) => product.category === 'bottom')).toBe(true);
    expect(outcome.message).toContain('robots.txt');
  });
});

describe('readProductDetails', () => {
  const product = (n: number) => makeProduct({ id: `boozt:p${n}`, storeId: 'boozt', source: 'crawl', productUrl: `https://www.boozt.com/se/en/sample/p${n}` });
  const detailPage = (availability: string) =>
    `<html><body><a href="/">home</a><p>299 kr 299 kr 299 kr</p><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'x', gtin13: '7300000000011', offers: { price: '299', priceCurrency: 'SEK', availability } })}</script></body></html>`;

  it('reads each product page and returns what it found', async () => {
    const result = await readProductDetails({
      parser: parser(),
      runner: htmlRunner({ 'https://www.boozt.com/se/en/sample/p1': detailPage('https://schema.org/InStock'), 'https://www.boozt.com/se/en/sample/p2': detailPage('https://schema.org/OutOfStock') }),
      products: [product(1), product(2)],
      limits: limits(),
      deps: deps(),
    });
    expect(result.status).toBe('done');
    expect(result.details).toEqual([
      { id: 'boozt:p1', sizes: [], inStock: true, gtin: '7300000000011' },
      { id: 'boozt:p2', sizes: [], inStock: false, gtin: '7300000000011' },
    ]);
    expect(slept).toEqual([3000]);
  });

  it('does not count a product as checked when its page states neither sizes nor stock', async () => {
    const silent = '<html><body><a href="/">home</a><p>299 kr 299 kr 299 kr</p></body></html>';
    const result = await readProductDetails({
      parser: parser(),
      runner: htmlRunner({ 'https://www.boozt.com/se/en/sample/p1': silent, 'https://www.boozt.com/se/en/sample/p2': detailPage('https://schema.org/InStock') }),
      products: [product(1), product(2)],
      limits: limits(),
      deps: deps(),
    });
    expect(result.status).toBe('done');
    expect(result.details.map((detail) => detail.id)).toEqual(['boozt:p2']);
    expect(result.message).toBe("Checked 2 products. 1 product page did not state sizes or stock, so it is still unconfirmed.");
  });

  it('stops when the store blocks, keeping what it already has', async () => {
    const result = await readProductDetails({
      parser: parser(),
      runner: htmlRunner({ 'https://www.boozt.com/se/en/sample/p1': detailPage('https://schema.org/InStock'), 'https://www.boozt.com/se/en/sample/p2': { status: 429, html: '' } }),
      products: [product(1), product(2)],
      limits: limits(),
      deps: deps(),
    });
    expect(result).toMatchObject({ status: 'blocked', message: 'The store answered 429.' });
    expect(result.details).toHaveLength(1);
  });
});

describe('limits and robots loading', () => {
  it('sets limits by depth and never paces faster than one request a second', () => {
    expect(defaultLimits('shallow', {})).toEqual({ delayMs: 3000, pagesPerListing: 1, maxPages: 12, timeoutMs: 45_000 });
    expect(defaultLimits('deep', { STILINDEX_CRAWL_DELAY_MS: '8000' })).toMatchObject({ delayMs: 8000, pagesPerListing: 8, maxPages: 80 });
    expect(defaultLimits('normal', { STILINDEX_CRAWL_DELAY_MS: '10' }).delayMs).toBe(1000);
    expect(defaultLimits('normal', { STILINDEX_CRAWL_DELAY_MS: 'fast' }).delayMs).toBe(3000);
  });

  it('treats a missing robots.txt as no rules and a failing one as unavailable', async () => {
    const answer = (status: number, body = '') => (async () => new Response(body, { status })) as typeof fetch;
    expect(await realLoadRobots(answer(200, 'User-agent: *\nDisallow: /x'))('https://www.boozt.com')).toEqual({ kind: 'rules', text: 'User-agent: *\nDisallow: /x' });
    expect(await realLoadRobots(answer(404))('https://www.boozt.com')).toEqual({ kind: 'none' });
    expect(await realLoadRobots(answer(503))('https://www.boozt.com')).toEqual({ kind: 'unavailable', reason: 'status 503' });
    expect(await realLoadRobots(answer(403))('https://www.boozt.com')).toEqual({ kind: 'unavailable', reason: 'status 403' });
    const broken = (async () => { throw new Error('ENOTFOUND'); }) as typeof fetch;
    expect(await realLoadRobots(broken)('https://www.boozt.com')).toEqual({ kind: 'unavailable', reason: 'network error' });
  });
});
