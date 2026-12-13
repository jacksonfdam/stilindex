import type { Category } from '@stilindex/core';
import { makeGenericParser } from './generic';
import type { RetailerParser } from '../types';

/**
 * Jack & Jones. Category pages read from the store's own navigation on
 * 2026-12-13: men from https://www.jackjones.com/en-se/clothing, women from
 * the JJXX line at https://www.jackjones.com/en-se/jjxx/clothing.
 *
 * The page data shape was not inspected, so the store keeps the generic
 * parser's best-effort extraction and stays labelled "not inspected". Only the
 * entry points are known. Shoes and accessories were in the men's menu without
 * a reachable link, so those categories stay empty for men until verified.
 */

const MEN_BASE = 'https://www.jackjones.com/en-se';
const WOMEN_BASE = 'https://www.jackjones.com/en-se/jjxx';

/** Men's category pages seen in the store's navigation. */
const MEN: Record<Category, string[]> = {
  top: [`${MEN_BASE}/t-shirts`, `${MEN_BASE}/shirts`, `${MEN_BASE}/knitwear`],
  outerwear: [`${MEN_BASE}/jackets`],
  bottom: [`${MEN_BASE}/jeans`, `${MEN_BASE}/trousers`],
  footwear: [],
  accessory: [],
};

/** Women's (JJXX) category pages seen in the store's navigation. */
const WOMEN: Record<Category, string[]> = {
  top: [`${WOMEN_BASE}/tops`, `${WOMEN_BASE}/shirts`, `${WOMEN_BASE}/knitwear`],
  outerwear: [`${WOMEN_BASE}/jackets`],
  bottom: [`${WOMEN_BASE}/jeans`, `${WOMEN_BASE}/trousers`, `${WOMEN_BASE}/skirts`],
  footwear: [],
  accessory: [`${WOMEN_BASE}/accessories`],
};

const base = makeGenericParser({
  storeId: 'jackjones',
  preferredRunners: ['obscura', 'agent-browser', 'cloudflare'],
});

export const jackjonesParser: RetailerParser = {
  ...base,
  listingUrls: (department, category) => (department === 'women' ? WOMEN : MEN)[category],
};
