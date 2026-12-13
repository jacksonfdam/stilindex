import type { Category } from '@stilindex/core';
import { makeGenericParser } from './generic';
import type { RetailerParser } from '../types';

/**
 * Brothers (menswear). Category pages read from the store's own navigation on
 * 2026-12-13, starting from https://www.brothers.se/klaeder/alla-styles.
 *
 * The page data shape was not inspected, so the store keeps the generic
 * parser's best-effort extraction (JSON-LD, then embedded JSON, then the card
 * markup) and stays labelled "not inspected". Only the entry points are known:
 * a crawl no longer has to discover them from the home page.
 */

const BASE = 'https://www.brothers.se/klaeder';

/** Men's category pages seen in the store's navigation. */
const MEN: Record<Category, string[]> = {
  top: [`${BASE}/t-shirts`, `${BASE}/skjortor`, `${BASE}/stickat`],
  outerwear: [`${BASE}/jackor`],
  bottom: [`${BASE}/jeans`, `${BASE}/byxor`],
  footwear: [`${BASE}/skor`],
  accessory: ['https://www.brothers.se/accessories'],
};

/** Brothers sells menswear only; there is no women's department to crawl. */
const WOMEN: Record<Category, string[]> = {
  top: [],
  outerwear: [],
  bottom: [],
  footwear: [],
  accessory: [],
};

const base = makeGenericParser({
  storeId: 'brothers',
  preferredRunners: ['cloudflare', 'browser-use', 'agent-browser'],
});

export const brothersParser: RetailerParser = {
  ...base,
  listingUrls: (department, category) => (department === 'women' ? WOMEN : MEN)[category],
};
