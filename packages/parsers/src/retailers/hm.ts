import type { Category } from '@stilindex/core';
import { readScriptJson } from '../extract/embedded';
import { detailFromJsonLd, productsFromJsonLd } from '../extract/jsonld';
import { EMPTY_RAW_PRODUCT, type RawProduct, type RetailerParser } from '../types';
import { STRUCTURED_PROMPT, dig, isNode, number, text, withPageParam } from './shared';

/**
 * H&M Sweden. Page structure recorded on 2026-12-05 from
 * https://www2.hm.com/sv_se/herr/produkter/jeans.html
 *
 * A listing embeds its products in `__NEXT_DATA__`, with a JSON-LD ItemList
 * as a thinner copy. Pages are addressed with `?page=<n>`.
 */

const BASE = 'https://www2.hm.com/sv_se/herr';
const WOMEN_BASE = 'https://www2.hm.com/sv_se/dam';

/** Men's category pages seen in the store's navigation. */
const MEN: Record<Category, string[]> = {
  top: [`${BASE}/produkter/t-shirts-linnen.html`],
  outerwear: [`${BASE}/produkter/ytterplagg.html`],
  bottom: [`${BASE}/produkter/jeans.html`, `${BASE}/produkter/byxor.html`],
  footwear: [`${BASE}/skor/visa-alla.html`],
  accessory: [`${BASE}/accessoarer/visa-alla.html`],
};

/**
 * Women's category pages, from the full menu embedded in the men's listing
 * pages a crawl saved on 2026-12-08. Knowing them means a women's crawl never
 * asks for the home page, which H&M answered with a challenge page that day.
 * Dresses have no category of their own here.
 */
const WOMEN: Record<Category, string[]> = {
  top: [`${WOMEN_BASE}/produkter/toppar.html`, `${WOMEN_BASE}/produkter/skjortor-blusar.html`, `${WOMEN_BASE}/produkter/koftor-trojor.html`],
  outerwear: [`${WOMEN_BASE}/produkter/jackor-kappor.html`],
  bottom: [`${WOMEN_BASE}/produkter/byxor.html`, `${WOMEN_BASE}/produkter/jeans.html`, `${WOMEN_BASE}/produkter/kjolar.html`],
  footwear: [`${WOMEN_BASE}/skor/visa-alla.html`],
  accessory: [`${WOMEN_BASE}/accessoarer/visa-alla.html`],
};

const HITS_PATH = ['props', 'pageProps', 'plpProps', 'productListingSectionProps', 'productListingData', 'hits'];

/** Price types that mark a reduced price. Only `whitePrice` was seen on the inspected page; the others are an assumption. */
const REDUCED_PRICE_TYPES = ['redPrice', 'yellowPrice'];

function priceOfType(prices: unknown[], types: string[]): number | null {
  const entry = prices.find((price) => isNode(price) && types.includes(String(price.priceType)));
  return isNode(entry) ? number(entry.price) : null;
}

function fromHit(hit: unknown): RawProduct | null {
  if (!isNode(hit)) return null;
  const title = text(hit.title);
  const url = text(hit.pdpUrl);
  if (!title || !url) return null;

  const prices = Array.isArray(hit.prices) ? hit.prices : [];
  const white = priceOfType(prices, ['whitePrice']);
  const reduced = priceOfType(prices, REDUCED_PRICE_TYPES);

  const sizes = Array.isArray(hit.sizes) ? hit.sizes.filter(isNode) : null;
  const inStockSizes = sizes?.filter((size) => (number(size.stock) ?? 0) > 0) ?? null;

  return {
    ...EMPTY_RAW_PRODUCT,
    title,
    url,
    brand: text(hit.brandName),
    sku: text(hit.articleCode),
    priceSEK: reduced ?? white,
    originalPriceSEK: reduced !== null ? white : null,
    imageUrl: text(hit.imageProductSrc) ?? text(hit.imageModelSrc),
    sizes: inStockSizes?.map((size) => text(size.name)).filter((name): name is string => name !== null) ?? null,
    inStock: inStockSizes ? inStockSizes.length > 0 : null,
  };
}

export const hmParser: RetailerParser = {
  storeId: 'hm',
  inspection: 'inspected',
  preferredRunners: ['cloudflare', 'agent-browser', 'obscura'],

  listingUrls: (department, category) => (department === 'women' ? WOMEN : MEN)[category],

  pageUrl: (listingUrl, page) => withPageParam(listingUrl, page),

  parseListing(page) {
    const hits = dig(readScriptJson(page.html, '__NEXT_DATA__'), HITS_PATH);
    if (Array.isArray(hits)) {
      const products = hits.map(fromHit).filter((product): product is RawProduct => product !== null);
      if (products.length > 0) return products;
    }
    // The page data is missing or has changed shape: fall back to the structured-data copy.
    return productsFromJsonLd(page.html);
  },

  parseProduct: (page) => detailFromJsonLd(page.html),
  structuredPrompt: STRUCTURED_PROMPT,
};
