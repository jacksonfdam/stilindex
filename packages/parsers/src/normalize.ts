import { createHash } from 'node:crypto';
import {
  ProductItemSchema,
  STORES,
  deriveTags,
  discountPercent,
  parseSEK,
  type Category,
  type Department,
  type ProductItem,
  type StoreId,
} from '@stilindex/core';
import { assertAllowedUrl } from './honest/allowlist';
import type { RawProduct } from './types';

export interface NormalizeContext {
  storeId: StoreId;
  department: Department;
  /** The category of the listing the product was found on. */
  category: Category;
  /** The page the product was found on; relative links resolve against it. */
  pageUrl: string;
  fetchedAt: string;
}

const MAX_TITLE = 200;
const MAX_PRICE_SEK = 1_000_000;
const MAX_SIZES = 40;
const ID_SAFE = /^[A-Za-z0-9_-]{1,80}$/;

/** Removes markup and control characters and collapses whitespace. Page text is never trusted to be plain. */
function cleanText(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const validPrice = (value: number | null): value is number =>
  value !== null && Number.isFinite(value) && value > 0 && value <= MAX_PRICE_SEK;

const price = (amount: number | null, shown: string | null): number | null => amount ?? (shown ? parseSEK(shown) : null);

function httpsUrl(link: string | null, base: string): string | null {
  if (!link || link.trim() === '') return null;
  try {
    const url = new URL(link.trim(), base);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** A stable id: the store's own code when it is link-safe, otherwise a hash of the product's address. */
function productId(storeId: StoreId, sku: string | null, productUrl: URL): string {
  if (sku && ID_SAFE.test(sku)) return `${storeId}:${sku}`;
  const digest = createHash('sha1').update(`${productUrl.pathname}${productUrl.search}`).digest('hex').slice(0, 16);
  return `${storeId}:u${digest}`;
}

/**
 * The gate between a page and the catalog. Whatever a parser read, a product
 * is kept only if its link is https on the store's own host, it has a title,
 * a sane price and an https image, and it passes the product schema.
 * Anything else returns null and is counted as dropped.
 */
export function toProductItem(raw: RawProduct, context: NormalizeContext): ProductItem | null {
  if (raw.url.trim() === '') return null;
  let productUrl: URL;
  try {
    productUrl = assertAllowedUrl(context.storeId, new URL(raw.url.trim(), context.pageUrl).toString());
  } catch {
    return null;
  }

  const title = cleanText(raw.title).slice(0, MAX_TITLE).trim();
  const priceSEK = price(raw.priceSEK, raw.priceText);
  const imageUrl = httpsUrl(raw.imageUrl, context.pageUrl);
  if (title === '' || !validPrice(priceSEK) || imageUrl === null) return null;

  const original = price(raw.originalPriceSEK, raw.originalPriceText);
  const originalPriceSEK = validPrice(original) && original > priceSEK ? original : null;
  const store = STORES[context.storeId];
  const tags = deriveTags(`${title} ${raw.colour ?? ''}`);
  const sizes = (raw.sizes ?? [])
    .map((size) => cleanText(size).slice(0, 20))
    .filter((size) => size !== '')
    .slice(0, MAX_SIZES);

  const candidate = {
    id: productId(context.storeId, raw.sku, productUrl),
    storeId: context.storeId,
    storeName: store.name,
    storeLogo: store.monogram,
    title,
    brand: cleanText(raw.brand ?? '').slice(0, 80),
    category: context.category,
    department: context.department,
    priceSEK,
    originalPriceSEK,
    discountPercent: discountPercent(priceSEK, originalPriceSEK),
    inStock: raw.inStock ?? true,
    sizes,
    imageUrl,
    productUrl: productUrl.toString(),
    ...tags,
    gtin: raw.gtin && cleanText(raw.gtin) !== '' ? cleanText(raw.gtin).slice(0, 40) : null,
    source: 'crawl' as const,
    fetchedAt: context.fetchedAt,
    // A listing that already told us the sizes has told us the stock too.
    detailFetchedAt: raw.sizes !== null ? context.fetchedAt : null,
  };

  const parsed = ProductItemSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** Normalises a page's products, removing duplicates. `dropped` counts everything that did not make it. */
export function toProductItems(raws: RawProduct[], context: NormalizeContext): { items: ProductItem[]; dropped: number } {
  const byId = new Map<string, ProductItem>();
  for (const raw of raws) {
    const item = toProductItem(raw, context);
    if (item && !byId.has(item.id)) byId.set(item.id, item);
  }
  return { items: [...byId.values()], dropped: raws.length - byId.size };
}
