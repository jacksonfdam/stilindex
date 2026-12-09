import type { Category, Department, RunnerId, RunnerStatus, StoreId } from '@stilindex/core';

/** One page as a browser backend saw it. */
export interface PageResult {
  /** The address that was asked for. */
  url: string;
  /** The address the browser ended on, after redirects. */
  finalUrl: string;
  /** The HTTP status, or null when the backend does not report one. */
  status: number | null;
  html: string;
  runner: RunnerId;
  fetchedAt: string;
}

/**
 * A product as read from a page, before any checking. Every field may be
 * wrong, missing or hostile; `toProductItem` decides what survives.
 */
export interface RawProduct {
  sku: string | null;
  /** May be relative to the page it was found on. */
  url: string;
  title: string;
  brand: string | null;
  priceSEK: number | null;
  /** The price as shown, when no number was available. */
  priceText: string | null;
  originalPriceSEK: number | null;
  originalPriceText: string | null;
  imageUrl: string | null;
  colour: string | null;
  inStock: boolean | null;
  sizes: string[] | null;
  gtin: string | null;
}

/** A `RawProduct` with every field empty, to spread over. */
export const EMPTY_RAW_PRODUCT: RawProduct = {
  sku: null,
  url: '',
  title: '',
  brand: null,
  priceSEK: null,
  priceText: null,
  originalPriceSEK: null,
  originalPriceText: null,
  imageUrl: null,
  colour: null,
  inStock: null,
  sizes: null,
  gtin: null,
};

export interface FetchOptions {
  timeoutMs: number;
}

/**
 * A browser backend. `html` backends return the rendered page for a parser
 * to read; `structured` backends are given a schema and return data.
 * No backend ever uses a stealth mode.
 */
export interface BrowserRunner {
  id: RunnerId;
  capabilities: { html: boolean; structured: boolean };
  /** Whether this backend can be used right now. Never throws. */
  detect(): Promise<RunnerStatus>;
  fetchHtml?(url: string, options: FetchOptions): Promise<PageResult>;
  extractStructured?(url: string, jsonSchema: object, prompt: string, options: FetchOptions): Promise<unknown>;
}

export type ProductDetailFields = Pick<RawProduct, 'sizes' | 'inStock' | 'gtin'>;

/** Everything store-specific about crawling one retailer. Honesty rules live in the crawl loop, not here. */
export interface RetailerParser {
  storeId: StoreId;
  /** Whether this store's pages were looked at when the parser was written. */
  inspection: 'inspected' | 'uninspected';
  /** Backends to try, in order. */
  preferredRunners: RunnerId[];
  /** Known category pages, or `'discover'` to find them from the links on the store's entry page. */
  listingUrls(department: Department, category: Category): string[] | 'discover';
  /** The address of page `page` (2 or more) of a listing, or null when it is not known how the store pages. */
  pageUrl(listingUrl: string, page: number, previous: PageResult): string | null;
  /** Products on a listing page. Pure; never throws; an unrecognised page gives an empty list. */
  parseListing(page: PageResult): RawProduct[];
  /** Sizes, stock and product code from a product page. Pure; never throws. */
  parseProduct(page: PageResult): ProductDetailFields;
  /** What to ask a structured backend for. */
  structuredPrompt: string;
  /** Hook for adding tracking to an outbound link. Unused today. */
  toOutboundUrl?(productUrl: string): string;
}

export type RunnerErrorCode = 'missing' | 'timeout' | 'exit' | 'bad-output' | 'http' | 'config' | 'cancelled';

/** A backend failed. `message` is written for the user and never contains a credential. */
export class RunnerError extends Error {
  constructor(
    readonly code: RunnerErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'RunnerError';
  }
}
