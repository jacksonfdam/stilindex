import { CATEGORIES, type OutfitLook } from '@stilindex/core';

export interface CheapestSwap {
  /** One id per filled slot, each the lowest-priced offer for that piece. */
  pieceIds: string[];
  /** What the look costs once every piece is swapped to its cheapest offer. */
  totalSEK: number;
  /** How much that saves against the look's current total; 0 when nothing is cheaper. */
  savingSEK: number;
}

/**
 * The cheapest way to buy a look: for each piece, the lowest price among the
 * piece itself and its store alternatives (same or similar item).
 */
export function cheapestSwap(look: OutfitLook): CheapestSwap {
  let total = 0;
  const pieceIds: string[] = [];

  for (const category of CATEGORIES) {
    const piece = look.pieces[category];
    if (!piece) continue;
    if (piece.kind === 'owned') {
      pieceIds.push(piece.item.id);
      continue;
    }
    const candidates = [piece.item, ...(look.alternatives[piece.item.id] ?? []).map((offer) => offer.product)];
    const cheapest = candidates.reduce((best, item) => (item.priceSEK < best.priceSEK ? item : best));
    pieceIds.push(cheapest.id);
    total += cheapest.priceSEK;
  }

  return { pieceIds, totalSEK: total, savingSEK: Math.max(0, look.totalSEK - total) };
}
