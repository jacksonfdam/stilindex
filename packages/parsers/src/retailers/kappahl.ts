import { load } from 'cheerio';
import type { Category } from '@stilindex/core';
import { readAssignedJson } from '../extract/embedded';
import { detailFromJsonLd } from '../extract/jsonld';
import { nextPageFromLinks } from '../extract/pagination';
import { EMPTY_RAW_PRODUCT, type RawProduct, type RetailerParser } from '../types';
import { STRUCTURED_PROMPT, dig, isNode, number, text } from './shared';

/**
 * Kappahl Sweden. Page structure recorded on 2026-12-05 from
 * https://www.kappahl.com/sv-se/herr/jeans
 *
 * A listing assigns its products to `window.CURRENT_PAGE`. The cards carry
 * the same information in `data-` attributes and are used as a fallback.
 * How the store pages its listings was not seen (the inspected category fit
 * on one page), so only a next page the page itself declares is followed.
 */

const BASE = 'https://www.kappahl.com/sv-se/herr';
const IMAGE_HOST = 'https://static.kappahl.com';

/** Men's category pages seen in the store's navigation. No men's shoe category was seen. */
const MEN: Record<Category, string[]> = {
  top: [`${BASE}/t-shirts--piketrojor`],
  outerwear: [`${BASE}/jackor--rockar`],
  bottom: [`${BASE}/jeans`, `${BASE}/byxor`],
  footwear: [],
  accessory: [`${BASE}/accessoarer`],
};

const imageUrl = (path: string | null): string | null => (path && path.startsWith('/') ? `${IMAGE_HOST}${path}` : path);

function fromData(entry: unknown): RawProduct | null {
  if (!isNode(entry)) return null;
  const title = text(entry.displayName);
  const url = text(entry.url);
  if (!title || !url) return null;

  const current = number(dig(entry.price, ['current', 'inclVat']));
  const original = number(dig(entry.price, ['original', 'inclVat']));
  const firstImage = Array.isArray(entry.images) && isNode(entry.images[0]) ? text(entry.images[0].url) : null;

  return {
    ...EMPTY_RAW_PRODUCT,
    title,
    url,
    brand: text(entry.brandName),
    sku: text(entry.code),
    priceSEK: current,
    originalPriceSEK: original !== null && current !== null && original > current ? original : null,
    imageUrl: imageUrl(firstImage ?? text(entry.thumbnailUrl)),
    colour: text(entry.color),
    inStock: typeof entry.buyable === 'boolean' ? entry.buyable : null,
  };
}

function fromCards(html: string): RawProduct[] {
  const $ = load(html);
  const products: RawProduct[] = [];
  $('div[data-test-id="product-link"]').each((_, element) => {
    const card = $(element);
    const link = card.find('a[data-scope-link="true"]').first();
    const url = link.attr('href')?.trim();
    const title = link.find('span').first().text().trim() || link.text().trim();
    if (!url || !title) return;

    const spans = card.find('span').toArray().map((span) => $(span).text().trim());
    products.push({
      ...EMPTY_RAW_PRODUCT,
      title,
      url,
      sku: card.attr('data-product-code')?.trim() ?? null,
      priceText: card.find('span[aria-hidden="true"]').first().text().trim() || null,
      originalPriceText: spans.find((value) => value.startsWith('Ursprungspris')) ?? null,
      imageUrl: imageUrl(card.find('picture img[itemprop="image"]').attr('src') ?? null),
    });
  });
  return products;
}

export const kappahlParser: RetailerParser = {
  storeId: 'kappahl',
  inspection: 'inspected',
  preferredRunners: ['obscura', 'agent-browser', 'cloudflare'],

  listingUrls: (department, category) => (department === 'women' ? 'discover' : MEN[category]),

  pageUrl: (_listingUrl, _page, previous) => nextPageFromLinks(previous.html, previous.finalUrl),

  parseListing(page) {
    const entries = dig(readAssignedJson(page.html, 'CURRENT_PAGE'), ['products']);
    if (Array.isArray(entries)) {
      const products = entries.map(fromData).filter((product): product is RawProduct => product !== null);
      if (products.length > 0) return products;
    }
    return fromCards(page.html);
  },

  parseProduct: (page) => detailFromJsonLd(page.html),
  structuredPrompt: STRUCTURED_PROMPT,
};
