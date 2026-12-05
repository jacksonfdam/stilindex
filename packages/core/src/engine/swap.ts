import type { Category, OutfitLook, ProductItem, StyleProfile } from '../schema';
import { piecePrice } from './look';
import { scoreItem } from './score';

const DEFAULT_LIMIT = 8;

/**
 * Replacements for one slot of a look, with every other slot left as it is.
 * Only products that keep the look at or under the maximum budget are
 * offered. Those that keep it inside the budget range come first; within
 * each group the best match leads, and the cheaper piece among equals.
 */
export function swapCandidates(input: {
  look: OutfitLook;
  slot: Category;
  candidates: ProductItem[];
  profile: StyleProfile;
  limit?: number;
}): ProductItem[] {
  const { look, slot, candidates, profile, limit = DEFAULT_LIMIT } = input;
  const current = look.pieces[slot];
  const restSEK = look.totalSEK - (current ? piecePrice(current) : 0);

  return candidates
    .filter((item) => item.category === slot && item.id !== current?.item.id)
    .filter((item) => restSEK + item.priceSEK <= profile.budgetMaxSEK)
    .map((item) => ({
      item,
      score: scoreItem(item, profile),
      underMinimum: restSEK + item.priceSEK < profile.budgetMinSEK,
    }))
    .sort(
      (a, b) =>
        Number(a.underMinimum) - Number(b.underMinimum) ||
        b.score - a.score ||
        a.item.priceSEK - b.item.priceSEK ||
        a.item.id.localeCompare(b.item.id),
    )
    .slice(0, limit)
    .map(({ item }) => item);
}
