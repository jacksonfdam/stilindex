import type { Category } from '@stilindex/core';
import { readScriptJson } from '../extract/embedded';
import { detailFromJsonLd } from '../extract/jsonld';
import { EMPTY_RAW_PRODUCT, type RawProduct, type RetailerParser } from '../types';
import { STRUCTURED_PROMPT, isNode, number, text } from './shared';

/**
 * Lindex Sweden. Page structure recorded on 2026-12-08 from pages a crawl
 * saved: https://www.lindex.com/se, /se/dam and /se/dam/festklader.
 *
 * Lindex sells women's, children's and baby clothing, underwear and beauty;
 * it has no men's section. A listing carries its products in the Nuxt page
 * data (`__NUXT_DATA__`), present whether or not the page's scripts ran. The
 * data has no product link or image address; the cards rendered from it, as
 * seen in a full browser, show both, built from the same fields:
 *   link:  /se/p/<styleId>-<colorId>-<sanitizedName>
 *   image: https://i8.amplience.net/i/Lindex/<media.fileName>/<sanitizedName>
 * Only `regularPrice` was seen. A product carrying any other price field is
 * skipped, because its regular price may not be the price to pay.
 * More products load with a "Visa mer" button that does not change the
 * address, so only the first page of a listing is read.
 */

const BASE = 'https://www.lindex.com/se/dam';
const IMAGE_BASE = 'https://i8.amplience.net/i/Lindex';
const IMAGE_SIZE = '?w=600&h=800&fmt=auto';

/** Women's category pages seen in the store's menu on /se/dam. No shoe category was there. */
const WOMEN: Record<Category, string[]> = {
  top: [`${BASE}/toppar-t-shirts`, `${BASE}/blusar-skjortor`, `${BASE}/trojor-cardigans`],
  outerwear: [`${BASE}/ytterklader`, `${BASE}/kavajer-tunna-jackor`],
  bottom: [`${BASE}/byxor`, `${BASE}/jeans`, `${BASE}/kjolar`],
  footwear: [],
  accessory: [`${BASE}/accessoarer`],
};

/** The Nuxt payload: every value stored once, objects and arrays holding indexes into the list. */
type Payload = unknown[];

const WRAPPERS = new Set(['ShallowReactive', 'Reactive', 'Ref', 'ShallowRef']);
const MAX_DEPTH = 8;

/** The value at `index`, with its references followed. Unknown or too-deep structures come back as null. */
function resolve(payload: Payload, index: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH || typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= payload.length) return null;
  const value = payload[index];
  if (Array.isArray(value)) {
    if (typeof value[0] === 'string' && WRAPPERS.has(value[0])) return resolve(payload, value[1], depth + 1);
    return value.map((entry) => resolve(payload, entry, depth + 1));
  }
  if (isNode(value)) return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, resolve(payload, entry, depth + 1)]));
  return value;
}

const isProductRecord = (value: unknown): value is Record<string, unknown> => isNode(value) && 'regularPrice' in value && 'styleId' in value;

function fromRecord(record: Record<string, unknown>): RawProduct | null {
  // A price field other than the regular one means the regular price may not be what the shopper pays.
  if (Object.keys(record).some((key) => /price/i.test(key) && key !== 'regularPrice')) return null;

  const title = text(record.name);
  const slug = text(record.sanitizedName);
  const styleId = text(record.styleId);
  const colorId = text(record.colorId);
  const price = isNode(record.regularPrice) ? number(record.regularPrice.value) : null;
  const fileName = isNode(record.media) ? text(record.media.fileName) : null;
  if (!title || !slug || !styleId || !colorId || price === null || !fileName) return null;

  const code = `${styleId}-${colorId}`;
  return {
    ...EMPTY_RAW_PRODUCT,
    title,
    brand: 'Lindex',
    sku: code,
    url: `https://www.lindex.com/se/p/${encodeURIComponent(code)}-${encodeURIComponent(slug)}`,
    priceSEK: price,
    imageUrl: `${IMAGE_BASE}/${encodeURIComponent(fileName)}/${encodeURIComponent(slug)}${IMAGE_SIZE}`,
  };
}

function productsFromPayload(html: string): RawProduct[] {
  const payload = readScriptJson(html, '__NUXT_DATA__');
  if (!Array.isArray(payload)) return [];
  const products: RawProduct[] = [];
  payload.forEach((value, index) => {
    if (!isProductRecord(value)) return;
    const record = resolve(payload, index);
    const product = isNode(record) ? fromRecord(record) : null;
    if (product) products.push(product);
  });
  return products;
}

export const lindexParser: RetailerParser = {
  storeId: 'lindex',
  inspection: 'inspected',
  preferredRunners: ['obscura', 'agent-browser', 'cloudflare'],

  listingUrls: (department, category) => (department === 'men' ? [] : WOMEN[category]),

  pageUrl: () => null,

  parseListing: (page) => productsFromPayload(page.html),

  parseProduct: (page) => detailFromJsonLd(page.html),
  structuredPrompt: STRUCTURED_PROMPT,
};
