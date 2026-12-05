import { STORE_IDS, type OutfitLook, type ProductItem, type StoreOffer } from '../schema';
import { normalizeText } from '../tags';
import { COLOR_KEYWORDS } from '../vocab';
import { piecesInOrder } from './look';

/** Normalised colour words, longest first, so "dark grey" is removed before "grey". */
const COLOUR_WORDS = Object.values(COLOR_KEYWORDS)
  .flat()
  .map(normalizeText)
  .sort((a, b) => b.length - a.length);

/**
 * A comparison key for "the same garment under the same name": lower case,
 * no diacritics or punctuation, and no colour words, since stores disagree
 * on whether the colour belongs in the title.
 */
export function normalizeTitle(brand: string, title: string): string {
  let text = ` ${normalizeText(`${brand} ${title}`)} `;
  for (const word of COLOUR_WORDS) text = text.split(` ${word} `).join(' ');
  return text.replace(/\s+/g, ' ').trim();
}

function isSameItem(piece: ProductItem, pieceTitle: string, other: ProductItem): boolean {
  if (piece.gtin !== null && piece.gtin === other.gtin) return true;
  return normalizeTitle(other.brand, other.title) === pieceTitle;
}

const sharesTag = (a: string[], b: string[]): boolean => a.some((tag) => b.includes(tag));

function isSimilarAndCheaper(piece: ProductItem, other: ProductItem): boolean {
  return (
    other.category === piece.category &&
    other.priceSEK < piece.priceSEK &&
    (sharesTag(piece.fitTags, other.fitTags) || sharesTag(piece.colorTags, other.colorTags))
  );
}

const cheapest = (items: ProductItem[]): ProductItem | undefined =>
  [...items].sort((a, b) => a.priceSEK - b.priceSEK || a.id.localeCompare(b.id))[0];

/**
 * Where else a piece can be bought. At most one offer per other store: the
 * same item when that store carries it, otherwise its cheapest similar
 * product that undercuts the piece. Cheapest offer first.
 *
 * The same item is looked up in the whole catalog. A similar item is a
 * suggestion, so it only comes from `similarPool`: pass the products the
 * profile allows, or a suggestion could be something the user excluded.
 */
export function findOffers(piece: ProductItem, catalog: ProductItem[], similarPool: ProductItem[] = catalog): StoreOffer[] {
  const pieceTitle = normalizeTitle(piece.brand, piece.title);
  const offers: StoreOffer[] = [];

  for (const storeId of STORE_IDS) {
    if (storeId === piece.storeId) continue;
    const inStore = catalog.filter((item) => item.storeId === storeId && item.id !== piece.id);

    const same = cheapest(inStore.filter((item) => isSameItem(piece, pieceTitle, item)));
    if (same) {
      offers.push({ storeId, product: same, match: 'same' });
      continue;
    }
    const similar = cheapest(
      similarPool.filter((item) => item.storeId === storeId && item.id !== piece.id && isSimilarAndCheaper(piece, item)),
    );
    if (similar) offers.push({ storeId, product: similar, match: 'similar' });
  }

  return offers.sort((a, b) => a.product.priceSEK - b.product.priceSEK || a.storeId.localeCompare(b.storeId));
}

/** Fills a look's alternatives for each bought piece. Owned pieces have nothing to compare. */
export function attachOffers(look: OutfitLook, catalog: ProductItem[], similarPool: ProductItem[] = catalog): OutfitLook {
  const alternatives: OutfitLook['alternatives'] = {};
  for (const piece of piecesInOrder(look.pieces)) {
    if (piece.kind === 'product') alternatives[piece.item.id] = findOffers(piece.item, catalog, similarPool);
  }
  return { ...look, alternatives };
}
