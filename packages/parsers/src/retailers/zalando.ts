import { load } from 'cheerio';
import type { Category } from '@stilindex/core';
import { detailFromJsonLd } from '../extract/jsonld';
import { EMPTY_RAW_PRODUCT, type RawProduct, type RetailerParser } from '../types';
import { STRUCTURED_PROMPT, withPageParam } from './shared';

/**
 * Zalando Sweden. Page structure recorded on 2026-12-08 from pages a crawl
 * saved (https://www.zalando.se/man-home/, /herrskor/, /man-accessoarer/,
 * /man-klader-trojor/ and their sale pages).
 *
 * Each product is an `<article>` whose `<h3>` holds two spans: the brand,
 * then the product name. Product links end in `.html`, with the store's
 * product code just before it. Sponsored collections and outfits use the
 * same cards but link elsewhere and show no price; they are skipped.
 * Listings page with `?p=<n>`.
 *
 * Prices: the first line is the price to pay. A card can add
 * "Ordinarie pris" (the regular price), "Medelpris" (an average price) and
 * "Senaste lägsta pris" (the lowest recent price). Only the regular price
 * counts as the original price; the others are not what the product cost
 * before it was reduced.
 */

const BASE = 'https://www.zalando.se';

/** Men's category pages seen in the store's navigation. */
const MEN: Record<Category, string[]> = {
  top: [`${BASE}/man-klader-overdelar/`, `${BASE}/man-klader-trojor/`],
  outerwear: [`${BASE}/man-klader-jackor/`, `${BASE}/man-klader-rockar/`],
  bottom: [`${BASE}/man-klader-byxor/`, `${BASE}/man-klader-jeans/`],
  footwear: [`${BASE}/herrskor/`],
  accessory: [`${BASE}/man-accessoarer/`],
};

/**
 * Women's category pages, from the women's menu on listing pages a women's
 * crawl saved on 2026-12-08. Dresses have no category of their own here.
 */
const WOMEN: Record<Category, string[]> = {
  top: [`${BASE}/damklader-toppar-t-shirts-kortarmade/`, `${BASE}/damklader-blusar-skjortor/`, `${BASE}/damklader-trojor-koftor/`],
  outerwear: [`${BASE}/damklader-jackor/`, `${BASE}/damklader-kappor/`],
  bottom: [`${BASE}/damklader-byxor/`, `${BASE}/damklader-jeans/`, `${BASE}/damklader-kjolar/`],
  footwear: [`${BASE}/damskor/`],
  accessory: [`${BASE}/dam-accessoarer/`],
};

/** A product page address and the product code in it, such as `…-sl122a00a-q11.html`. */
const PRODUCT_LINK = /-([a-z0-9]{9}-[a-z0-9]{3})\.html$/i;

const REGULAR_PRICE_LABEL = 'Ordinarie pris';

function fromCards(html: string, pageUrl: string): RawProduct[] {
  const $ = load(html);
  const products: RawProduct[] = [];
  $('article').each((_, element) => {
    const card = $(element);
    const parts = card.find('h3').first().children('span');
    if (parts.length !== 2) return;
    const brand = parts.eq(0).text().trim();
    const title = parts.eq(1).text().trim();

    const href = card.find('a[href]').first().attr('href')?.trim();
    if (!href || !title) return;
    let url: URL;
    try {
      url = new URL(href, pageUrl);
    } catch {
      return;
    }
    const code = PRODUCT_LINK.exec(url.pathname)?.[1];
    if (!code) return;

    // Each line of the price block: its label (if any), then amounts.
    const lines = card
      .find('header section')
      .first()
      .children('p')
      .toArray()
      .map((line) => $(line).children('span').toArray().map((span) => $(span).text().trim()));
    const amountIn = (line: string[] | undefined): string | null => line?.find((value) => /\d.*kr/.test(value)) ?? null;
    const priceText = amountIn(lines[0]);
    if (!priceText) return;
    const regular = lines.slice(1).find((line) => line[0]?.startsWith(REGULAR_PRICE_LABEL));

    products.push({
      ...EMPTY_RAW_PRODUCT,
      title,
      brand: brand || null,
      url: url.toString(),
      sku: code,
      priceText,
      originalPriceText: amountIn(regular),
      imageUrl: card.find('img').first().attr('src')?.trim() ?? null,
    });
  });
  return products;
}

export const zalandoParser: RetailerParser = {
  storeId: 'zalando',
  inspection: 'inspected',
  // Backends that return the page come first, so this parser reads it; browser-use asks a paid model instead.
  preferredRunners: ['cloudflare', 'agent-browser', 'browser-use'],

  listingUrls: (department, category) => (department === 'women' ? WOMEN : MEN)[category],

  pageUrl: (listingUrl, page) => withPageParam(listingUrl, page, 'p'),

  parseListing: (page) => fromCards(page.html, page.finalUrl),

  parseProduct: (page) => detailFromJsonLd(page.html),
  structuredPrompt: STRUCTURED_PROMPT,
};
