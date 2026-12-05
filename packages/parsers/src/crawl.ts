import {
  CATEGORIES,
  PAGES_PER_LISTING,
  STORES,
  type Category,
  type CrawlDepth,
  type Department,
  type ProductItem,
} from '@stilindex/core';
import { discoverListingUrls } from './extract/discover';
import { isAllowedUrl } from './honest/allowlist';
import { detectBlock } from './honest/block';
import { crawlDelayMs, isAllowedByRobots, parseRobots, type RobotsRules } from './honest/robots';
import { toProductItems } from './normalize';
import { STRUCTURED_SCHEMA } from './retailers/shared';
import { EMPTY_RAW_PRODUCT, type BrowserRunner, type PageResult, type RawProduct, type RetailerParser } from './types';

/**
 * The crawl loop. Every rule that makes a crawl honest lives here, once, for
 * every store and every backend: read robots.txt first and obey it, request
 * only the store's own https pages, one at a time with a pause in between,
 * stay under a page limit, and stop the moment the store refuses. A refusal
 * is reported as a refusal; it never looks like a store with no products.
 */

export type RobotsLoad = { kind: 'rules'; text: string } | { kind: 'none' } | { kind: 'unavailable'; reason: string };

export interface CrawlDeps {
  loadRobots(origin: string): Promise<RobotsLoad>;
  sleep(ms: number): Promise<void>;
  now(): Date;
}

export interface CrawlLimits {
  /** Pause before every request after the first. */
  delayMs: number;
  pagesPerListing: number;
  /** The most requests one crawl makes to the store, entry page included. */
  maxPages: number;
  timeoutMs: number;
}

export interface CrawlOutcome {
  /** `blocked`: the store refused. `failed`: something on our side, or a layout we cannot read. */
  status: 'done' | 'blocked' | 'failed';
  products: ProductItem[];
  /** Listing pages that loaded and were read. */
  pagesDone: number;
  /** Entries on those pages that were not usable products. */
  dropped: number;
  message: string;
}

const MIN_DELAY_MS = 1000;
const DEFAULT_DELAY_MS = 3000;
const MAX_PAGES: Record<CrawlDepth, number> = { shallow: 12, normal: 30, deep: 80 };
const PAGE_TIMEOUT_MS = 45_000;
const ROBOTS_TIMEOUT_MS = 15_000;

/** The limits for a depth. The pause can be lengthened from the environment, never shortened below one second. */
export function defaultLimits(depth: CrawlDepth, env: Record<string, string | undefined>): CrawlLimits {
  const configured = Number(env.STILINDEX_CRAWL_DELAY_MS);
  return {
    delayMs: Number.isFinite(configured) && configured > 0 ? Math.max(MIN_DELAY_MS, configured) : DEFAULT_DELAY_MS,
    pagesPerListing: PAGES_PER_LISTING[depth],
    maxPages: MAX_PAGES[depth],
    timeoutMs: PAGE_TIMEOUT_MS,
  };
}

/**
 * Fetches a store's robots.txt. A missing file means no rules. Anything else
 * that is not a clean answer (a server error, a refusal, no connection)
 * means the rules are unknown, and an unknown rule book is not permission.
 */
export function realLoadRobots(fetchImpl: typeof fetch): CrawlDeps['loadRobots'] {
  return async (origin) => {
    try {
      const response = await fetchImpl(`${origin}/robots.txt`, { signal: AbortSignal.timeout(ROBOTS_TIMEOUT_MS) });
      if (response.status === 404 || response.status === 410) return { kind: 'none' };
      if (!response.ok) return { kind: 'unavailable', reason: `status ${response.status}` };
      return { kind: 'rules', text: await response.text() };
    } catch {
      return { kind: 'unavailable', reason: 'network error' };
    }
  };
}

const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'Unexpected error.').slice(0, 300);

type StructuredReading = { refused: true; reason: string } | { refused: false; raws: RawProduct[] };

/**
 * Reads a structured backend's answer: `{ refused, reason, products }`, or a
 * bare list of products. Null when it is neither.
 */
function readStructured(answer: unknown): StructuredReading | null {
  const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value : null);
  const amount = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

  let list: unknown = answer;
  if (typeof answer === 'object' && answer !== null && !Array.isArray(answer)) {
    const object = answer as Record<string, unknown>;
    if (object.refused === true) {
      return { refused: true, reason: text(object.reason)?.slice(0, 300) ?? 'The store refused the page.' };
    }
    list = object.products;
  }
  if (!Array.isArray(list)) return null;

  const raws = list
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry) => ({
      ...EMPTY_RAW_PRODUCT,
      sku: text(entry.sku),
      url: text(entry.url) ?? '',
      title: text(entry.title) ?? '',
      brand: text(entry.brand),
      priceSEK: amount(entry.priceSEK),
      originalPriceSEK: amount(entry.originalPriceSEK),
      imageUrl: text(entry.imageUrl),
      colour: text(entry.colour),
    }));
  return { refused: false, raws };
}

/** What one attempt to read a page ended in. */
type Step =
  | { kind: 'page'; page: PageResult; raws: RawProduct[] | null }
  | { kind: 'skipped'; why: 'robots' | 'host' }
  | { kind: 'limit' }
  | { kind: 'stop'; status: 'blocked' | 'failed'; message: string };

/**
 * The gatekeeper every request goes through: allowlist, robots, page limit,
 * stop signal, pause, then the backend, then block detection.
 */
class Visitor {
  requests = 0;
  skippedByRobots = 0;
  private readonly delayMs: number;

  constructor(
    private readonly parser: RetailerParser,
    private readonly runner: BrowserRunner,
    private readonly rules: RobotsRules,
    private readonly limits: CrawlLimits,
    private readonly deps: CrawlDeps,
    private readonly signal?: AbortSignal,
  ) {
    this.delayMs = Math.max(limits.delayMs, crawlDelayMs(rules) ?? 0);
  }

  private robotsAllow(url: string): boolean {
    const { pathname, search } = new URL(url);
    return isAllowedByRobots(this.rules, `${pathname}${search}`);
  }

  /** Reads one page. `structured` asks a structured backend for products instead of HTML. */
  async visit(url: string, structured: boolean): Promise<Step> {
    if (!isAllowedUrl(this.parser.storeId, url)) return { kind: 'skipped', why: 'host' };
    if (!this.robotsAllow(url)) {
      this.skippedByRobots += 1;
      return { kind: 'skipped', why: 'robots' };
    }
    if (this.requests >= this.limits.maxPages) return { kind: 'limit' };
    if (this.signal?.aborted) return { kind: 'stop', status: 'failed', message: 'Stopped.' };

    if (this.requests > 0) await this.deps.sleep(this.delayMs);
    this.requests += 1;

    try {
      if (structured) {
        const answer = await this.runner.extractStructured!(url, STRUCTURED_SCHEMA, this.parser.structuredPrompt, {
          timeoutMs: this.limits.timeoutMs,
        });
        const reading = readStructured(answer);
        if (reading === null) return { kind: 'stop', status: 'failed', message: `The ${this.runner.id} backend did not return a list of products.` };
        if (reading.refused) return { kind: 'stop', status: 'blocked', message: reading.reason };
        const page: PageResult = { url, finalUrl: url, status: null, html: '', runner: this.runner.id, fetchedAt: this.deps.now().toISOString() };
        return { kind: 'page', page, raws: reading.raws };
      }

      const page = await this.runner.fetchHtml!(url, { timeoutMs: this.limits.timeoutMs });
      // Where the browser ended up matters as much as where it was sent.
      if (page.finalUrl !== url) {
        if (!isAllowedUrl(this.parser.storeId, page.finalUrl)) {
          let host = 'another site';
          try {
            host = new URL(page.finalUrl).host;
          } catch {
            // Keep the generic wording.
          }
          return { kind: 'stop', status: 'blocked', message: `The store sent the browser to ${host} instead of the page asked for.` };
        }
        if (!this.robotsAllow(page.finalUrl)) {
          this.skippedByRobots += 1;
          return { kind: 'skipped', why: 'robots' };
        }
      }
      const verdict = detectBlock(page);
      if (verdict.blocked) return { kind: 'stop', status: 'blocked', message: verdict.reason };
      return { kind: 'page', page, raws: null };
    } catch (error) {
      return { kind: 'stop', status: 'failed', message: messageOf(error) };
    }
  }
}

async function loadRules(parser: RetailerParser, deps: CrawlDeps): Promise<RobotsRules | { refused: string }> {
  const robots = await deps.loadRobots(new URL(STORES[parser.storeId].homeUrl).origin);
  if (robots.kind === 'unavailable') {
    return { refused: `robots.txt could not be read (${robots.reason}), so nothing was crawled.` };
  }
  return parseRobots(robots.kind === 'rules' ? robots.text : '');
}

export interface CrawlInput {
  parser: RetailerParser;
  runner: BrowserRunner;
  department: Department;
  limits: CrawlLimits;
  deps: CrawlDeps;
  onProgress(progress: { pagesDone: number; itemsFound: number }): void;
  signal?: AbortSignal;
}

/** Crawls one store's listing pages for a department and returns validated products with an outcome in words. */
export async function crawlStore(input: CrawlInput): Promise<CrawlOutcome> {
  const { parser, runner, department, limits, deps } = input;
  const store = STORES[parser.storeId];
  const products = new Map<string, ProductItem>();
  let pagesDone = 0;
  let dropped = 0;

  const end = (status: CrawlOutcome['status'], message: string): CrawlOutcome => ({
    status,
    products: [...products.values()],
    pagesDone,
    dropped,
    message,
  });

  const rules = await loadRules(parser, deps);
  if ('refused' in rules) return end('blocked', rules.refused);

  const visitor = new Visitor(parser, runner, rules, limits, deps, input.signal);
  const structured = !runner.capabilities.html;
  let entryPage: PageResult | null | undefined;
  let entryRefusedByRobots = false;
  let discoveryTried = false;
  let listingsKnown = 0;
  let reachedLimit = false;

  /** The category pages to crawl, discovering them from the entry page when the parser does not know them. */
  const listingsFor = async (category: Category): Promise<string[] | Step> => {
    const known = parser.listingUrls(department, category);
    if (known !== 'discover') return known;
    if (structured) return [];
    discoveryTried = true;
    if (entryPage === undefined) {
      const step = await visitor.visit(store.homeUrl, false);
      if (step.kind === 'stop' || step.kind === 'limit') return step;
      entryPage = step.kind === 'page' ? step.page : null;
      entryRefusedByRobots = step.kind === 'skipped' && step.why === 'robots';
    }
    return entryPage ? discoverListingUrls(entryPage.html, entryPage.finalUrl, parser.storeId, department, category) : [];
  };

  crawling: for (const category of CATEGORIES) {
    const listings = await listingsFor(category);
    if (!Array.isArray(listings)) {
      if (listings.kind === 'stop') return end(listings.status, listings.message);
      reachedLimit = true;
      break;
    }
    listingsKnown += listings.length;

    for (const listingUrl of listings) {
      let url: string | null = listingUrl;
      for (let pageNumber = 1; url !== null && pageNumber <= limits.pagesPerListing; pageNumber += 1) {
        const step: Step = await visitor.visit(url, structured);
        if (step.kind === 'stop') return end(step.status, step.message);
        if (step.kind === 'limit') {
          reachedLimit = true;
          break crawling;
        }
        if (step.kind === 'skipped') break;

        const raws = step.raws ?? parser.parseListing(step.page);
        const result = toProductItems(raws, {
          storeId: parser.storeId,
          department,
          category,
          pageUrl: step.page.finalUrl,
          fetchedAt: deps.now().toISOString(),
        });
        for (const item of result.items) if (!products.has(item.id)) products.set(item.id, item);
        dropped += result.dropped;
        pagesDone += 1;
        input.onProgress({ pagesDone, itemsFound: products.size });

        url = pageNumber < limits.pagesPerListing ? parser.pageUrl(listingUrl, pageNumber + 1, step.page) : null;
      }
    }
  }

  if (listingsKnown === 0 && !reachedLimit) {
    if (structured && CATEGORIES.some((category) => parser.listingUrls(department, category) === 'discover')) {
      return end('failed', `The ${runner.id} backend cannot find this store's category pages. Use another backend.`);
    }
    // Finding nothing to crawl is only "nothing in that department" when the parser said so itself.
    if (entryRefusedByRobots) {
      return end('failed', "robots.txt disallows the store's home page, which is needed to find its category pages.");
    }
    if (discoveryTried) return end('failed', "Could not find this store's category pages on its home page.");
    return end('done', 'This store has nothing in that department.');
  }
  if (pagesDone > 0 && products.size === 0) {
    return end('failed', "The pages loaded, but no products could be read from them. The store's layout may have changed.");
  }

  const parts = [`Read ${products.size} ${plural(products.size, 'product', 'products')} from ${pagesDone} ${plural(pagesDone, 'page', 'pages')}.`];
  if (dropped > 0) parts.push(`${dropped} ${plural(dropped, 'entry was', 'entries were')} skipped as incomplete.`);
  if (visitor.skippedByRobots > 0) {
    const n = visitor.skippedByRobots;
    parts.push(`${n} ${plural(n, 'page was', 'pages were')} skipped because robots.txt ${plural(n, 'disallows it', 'disallows them')}.`);
  }
  if (reachedLimit) parts.push('The page limit for this depth was reached.');
  return end('done', parts.join(' '));
}

export interface ProductDetailResult {
  status: 'done' | 'blocked' | 'failed';
  details: { id: string; sizes: string[]; inStock: boolean; gtin: string | null }[];
  message: string;
}

/** Reads the product pages of a look's pieces for sizes, stock and product code, under the same rules as a crawl. */
export async function readProductDetails(input: {
  parser: RetailerParser;
  runner: BrowserRunner;
  products: ProductItem[];
  limits: CrawlLimits;
  deps: CrawlDeps;
  signal?: AbortSignal;
}): Promise<ProductDetailResult> {
  const { parser, runner, products, limits, deps } = input;
  const details: ProductDetailResult['details'] = [];

  if (!runner.capabilities.html) {
    return { status: 'failed', details, message: `The ${runner.id} backend cannot read product pages. Use another backend.` };
  }
  const rules = await loadRules(parser, deps);
  if ('refused' in rules) return { status: 'blocked', details, message: rules.refused };

  const visitor = new Visitor(parser, runner, rules, limits, deps, input.signal);
  let read = 0;
  let silent = 0;
  for (const product of products) {
    const step = await visitor.visit(product.productUrl, false);
    if (step.kind === 'stop') return { status: step.status, details, message: step.message };
    if (step.kind !== 'page') continue;
    read += 1;

    const found = parser.parseProduct(step.page);
    // A page that says nothing about sizes or stock confirms nothing; the product stays unconfirmed.
    if (found.sizes === null && found.inStock === null) {
      silent += 1;
      continue;
    }
    details.push({
      id: product.id,
      sizes: found.sizes ?? product.sizes,
      inStock: found.inStock ?? product.inStock,
      gtin: found.gtin ?? product.gtin,
    });
  }

  const parts = [`Checked ${read} ${plural(read, 'product', 'products')}.`];
  if (silent > 0) {
    parts.push(
      `${silent} product ${plural(silent, 'page did', 'pages did')} not state sizes or stock, so ${plural(silent, 'it is', 'they are')} still unconfirmed.`,
    );
  }
  return { status: 'done', details, message: parts.join(' ') };
}
