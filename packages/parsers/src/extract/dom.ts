import { load, type Cheerio, type CheerioAPI } from 'cheerio';
import { EMPTY_RAW_PRODUCT, type RawProduct } from '../types';

/** Cheerio's node type, taken from its own `load` so no extra dependency is needed. */
type AnyNode = Exclude<Parameters<typeof load>[0], string | Buffer | unknown[]>;

const PRICE_TEXT = /\d[\d\s.,]*\s*(?:kr\.?|SEK|:-)/i;
const ALL_PRICES = new RegExp(PRICE_TEXT.source, 'gi');
const DISCOUNT_BADGE = /[-−]?\s?\d{1,2}\s?%/g;

/** How far up from a link to look for the card that holds its price. */
const CARD_DEPTH = 3;

/** Longer than this, a card's text is more than a product name (sizes, colours, badges), so it is not used as one. */
const MAX_NAME_LENGTH = 120;

/** The visible text of an element, with a space wherever two pieces of text meet (`<span>A</span><span>B</span>` reads "A B"). */
function visibleText($: CheerioAPI, element: Cheerio<AnyNode>): string {
  return element
    .find('*')
    .addBack()
    .contents()
    .filter((_, node) => node.type === 'text')
    .map((_, node) => $(node).text().trim())
    .get()
    .filter(Boolean)
    .join(' ');
}

const withoutPrices = (text: string): string => text.replace(ALL_PRICES, ' ').replace(DISCOUNT_BADGE, ' ').replace(/\s+/g, ' ').trim();

/**
 * The product's name in its card. The card's own text comes first: a heading
 * if it has one, otherwise everything it shows except prices and discount
 * badges. The image's alt text is the last resort, because some stores use it
 * to describe the photo ("Young man wearing…") rather than to name the product.
 */
function cardName($: CheerioAPI, card: Cheerio<AnyNode>, image: Cheerio<AnyNode>): string {
  const heading = card.find('h1, h2, h3, h4, h5, h6, [itemprop="name"]').first();
  const fromHeading = heading.length > 0 ? withoutPrices(visibleText($, heading)) : '';
  if (fromHeading) return fromHeading;
  const fromCard = withoutPrices(visibleText($, card));
  if (fromCard && fromCard.length <= MAX_NAME_LENGTH) return fromCard;
  return image.attr('alt')?.trim() || fromCard;
}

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
    let card: Cheerio<AnyNode> = link;
    let priceBlock: Cheerio<AnyNode> | null = null;
    let price: string | null = null;
    for (let level = 0; level <= CARD_DEPTH && price === null; level += 1) {
      const otherProducts = card
        .find('a[href]')
        .filter((__, other) => $(other).find('img').length > 0 && $(other).attr('href')?.trim() !== href);
      if (otherProducts.length > 0) break;
      price = PRICE_TEXT.exec(card.text())?.[0].trim() ?? null;
      if (price !== null) priceBlock = card;
      card = card.parent();
    }
    if (price === null || priceBlock === null) return;

    seen.add(href);
    products.push({
      ...EMPTY_RAW_PRODUCT,
      url: href,
      title: cardName($, priceBlock, image),
      imageUrl: image.attr('src') ?? image.attr('data-src') ?? null,
      priceText: price,
    });
  });
  return products;
}
