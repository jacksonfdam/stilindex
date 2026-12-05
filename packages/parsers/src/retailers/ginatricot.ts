import { load } from 'cheerio';
import { detailFromJsonLd } from '../extract/jsonld';
import { nextPageFromLinks } from '../extract/pagination';
import { EMPTY_RAW_PRODUCT, type RawProduct, type RetailerParser } from '../types';
import { STRUCTURED_PROMPT } from './shared';

/**
 * Gina Tricot Sweden. Page structure recorded on 2026-12-05 from
 * https://www.ginatricot.com/se/klader/klanningarjumpsuits
 *
 * Womenswear only. Products are read from the cards, which carry `data-`
 * attributes. The page also holds a script payload with the same products,
 * but that payload contains a search vendor's API key, so it is never read.
 * More products load through a button; only a next page the page itself
 * declares is followed.
 */

const BASE = 'https://www.ginatricot.com/se/klader';

/** The store sells its own label; the cards do not name a brand. */
const BRAND = 'Gina Tricot';

export const ginatricotParser: RetailerParser = {
  storeId: 'ginatricot',
  inspection: 'inspected',
  preferredRunners: ['obscura', 'agent-browser', 'cloudflare'],

  listingUrls(department, category) {
    if (department === 'men') return [];
    return category === 'top' ? [`${BASE}/knitted`, `${BASE}/trojor/koftorcardigans`] : 'discover';
  },

  pageUrl: (_listingUrl, _page, previous) => nextPageFromLinks(previous.html, previous.finalUrl),

  parseListing(page) {
    const $ = load(page.html);
    const products: RawProduct[] = [];
    $('div[data-product-card="true"]').each((_, element) => {
      const card = $(element);
      const imageLink = card.find('a[data-prank]').first();
      const image = imageLink.children('img').first();
      const url = imageLink.attr('href')?.trim();
      const priceText = card.find('div.flex.gap-2 > p').first().text().trim();
      const title = card.find('a').eq(1).find('p').first().text().trim() || image.attr('alt')?.trim() || '';
      // A card without a link or a price is not something a shopper can act on.
      if (!url || priceText === '' || title === '') return;

      products.push({
        ...EMPTY_RAW_PRODUCT,
        title,
        url,
        brand: BRAND,
        sku: card.attr('data-item-id')?.trim() ?? null,
        priceText,
        imageUrl: image.attr('src') ?? null,
      });
    });
    return products;
  },

  parseProduct: (page) => detailFromJsonLd(page.html),
  structuredPrompt: STRUCTURED_PROMPT,
};
