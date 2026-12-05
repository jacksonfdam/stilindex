import { load } from 'cheerio';
import { EMPTY_RAW_PRODUCT, type RawProduct } from '../types';

const PRICE_TEXT = /\d[\d\s.,]*\s*(?:kr\.?|SEK|:-)/i;

/** How far up from a link to look for the card that holds its price. */
const CARD_DEPTH = 3;

/**
 * Last resort for a page with no structured data: every link that holds an
 * image and sits in a block showing a price is taken to be a product card.
 * Crude, and only used for stores whose pages have not been inspected.
 */
export function productsFromDom(html: string): RawProduct[] {
  const $ = load(html);
  const seen = new Set<string>();
  const products: RawProduct[] = [];

  $('a[href]').each((_, element) => {
    const link = $(element);
    const image = link.find('img').first();
    const href = link.attr('href')?.trim();
    if (!href || image.length === 0 || seen.has(href)) return;

    // Climb to the block that holds this link's price, but never into a block
    // that holds other products too: its price would belong to one of them.
    let card = link;
    let price: string | null = null;
    for (let level = 0; level <= CARD_DEPTH && price === null; level += 1) {
      const otherProducts = card
        .find('a[href]')
        .filter((__, other) => $(other).find('img').length > 0 && $(other).attr('href')?.trim() !== href);
      if (otherProducts.length > 0) break;
      price = PRICE_TEXT.exec(card.text())?.[0].trim() ?? null;
      card = card.parent();
    }
    if (price === null) return;

    seen.add(href);
    products.push({
      ...EMPTY_RAW_PRODUCT,
      url: href,
      title: image.attr('alt')?.trim() || link.text().trim(),
      imageUrl: image.attr('src') ?? image.attr('data-src') ?? null,
      priceText: price,
    });
  });
  return products;
}
