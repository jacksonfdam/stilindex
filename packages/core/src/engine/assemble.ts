import { OPTIONAL_SLOTS, REQUIRED_SLOTS } from '../defaults';
import { CATEGORIES, type Category, type LookPiece, type OutfitLook, type ProductItem, type StyleProfile } from '../schema';
import { buildLook, piecePrice, piecesInOrder, type Slots } from './look';
import { scoreItem } from './score';

/** How many of the best-matching, and how many of the cheapest, candidates per slot the search considers. */
const CANDIDATES_PER_SLOT = 12;

/** A product may appear in at most this many suggested looks, so the feed stays varied. */
const MAX_USES_PER_PRODUCT = 2;

export type CompleteResult =
  | { ok: true; look: OutfitLook }
  | { ok: false; reason: 'no-candidates'; slot: Category }
  | { ok: false; reason: 'over-budget' };

const byScoreThenId = (a: OutfitLook, b: OutfitLook): number => b.score - a.score || a.id.localeCompare(b.id);

/**
 * The candidates the search considers for each category: the best matches
 * and the cheapest ones. Taking only the best matches would ignore price,
 * and a tight budget would then find nothing even though cheaper pieces fit.
 * Returned best match first; equal scores go to the cheaper piece, then by
 * id, so results never depend on input order.
 */
function rankBySlot(candidates: ProductItem[], profile: StyleProfile): Record<Category, ProductItem[]> {
  const scored = candidates.map((item) => ({ item, score: scoreItem(item, profile) }));
  const byMatch = (a: (typeof scored)[number], b: (typeof scored)[number]): number =>
    b.score - a.score || a.item.priceSEK - b.item.priceSEK || a.item.id.localeCompare(b.item.id);
  const byPrice = (a: (typeof scored)[number], b: (typeof scored)[number]): number =>
    a.item.priceSEK - b.item.priceSEK || b.score - a.score || a.item.id.localeCompare(b.item.id);

  return Object.fromEntries(
    CATEGORIES.map((category) => {
      const inSlot = scored.filter(({ item }) => item.category === category);
      const best = [...inSlot].sort(byMatch).slice(0, CANDIDATES_PER_SLOT);
      const cheapest = [...inSlot].sort(byPrice).slice(0, CANDIDATES_PER_SLOT);
      const chosen = [...new Set([...best, ...cheapest])].sort(byMatch);
      return [category, chosen.map(({ item }) => item)];
    }),
  ) as Record<Category, ProductItem[]>;
}

const asPiece = (item: ProductItem): LookPiece => ({ kind: 'product', item, locked: false });

const totalOf = (pieces: Slots): number => piecesInOrder(pieces).reduce((sum, piece) => sum + piecePrice(piece), 0);

/** Every way to fill the required slots: a locked slot keeps its piece, an open one tries each ranked candidate. */
function requiredCombinations(
  locked: Slots,
  ranked: Record<Category, ProductItem[]>,
): { combinations: Slots[] } | { emptySlot: Category } {
  let combinations: Slots[] = [{}];
  for (const slot of REQUIRED_SLOTS) {
    const lockedPiece = locked[slot];
    const options = lockedPiece ? [lockedPiece] : ranked[slot].map(asPiece);
    if (options.length === 0) return { emptySlot: slot };
    combinations = combinations.flatMap((partial) => options.map((piece) => ({ ...partial, [slot]: piece })));
  }
  return { combinations };
}

/**
 * Adds outerwear, then an accessory: a locked piece always, otherwise the
 * best-ranked candidate that is still allowed and keeps the total at or under the maximum.
 */
function withOptionalSlots(
  base: Slots,
  locked: Slots,
  ranked: Record<Category, ProductItem[]>,
  maxSEK: number,
  allowed: (item: ProductItem) => boolean,
): Slots {
  const pieces: Slots = { ...base };
  let total = totalOf(pieces);
  for (const slot of OPTIONAL_SLOTS) {
    const lockedPiece = locked[slot];
    if (lockedPiece) {
      pieces[slot] = lockedPiece;
      total += piecePrice(lockedPiece);
      continue;
    }
    const pick = ranked[slot].find((item) => allowed(item) && total + item.priceSEK <= maxSEK);
    if (pick) {
      pieces[slot] = asPiece(pick);
      total += pick.priceSEK;
    }
  }
  return pieces;
}

/**
 * Suggests complete looks for a profile. Every look returned sits inside the
 * budget range; an empty list means a required slot has no candidate or no
 * combination fits the range.
 */
export function suggestLooks(input: { candidates: ProductItem[]; profile: StyleProfile; limit: number }): OutfitLook[] {
  const { candidates, profile, limit } = input;
  const ranked = rankBySlot(candidates, profile);
  const required = requiredCombinations({}, ranked);
  if ('emptySlot' in required) return [];

  const cores = required.combinations
    .filter((pieces) => totalOf(pieces) <= profile.budgetMaxSEK)
    .map((pieces) => buildLook(pieces, profile, 'suggested'))
    .sort(byScoreThenId);

  const uses = new Map<string, number>();
  const usedUp = (item: ProductItem): boolean => (uses.get(item.id) ?? 0) >= MAX_USES_PER_PRODUCT;
  const chosen: OutfitLook[] = [];

  for (const core of cores) {
    if (chosen.length >= limit) break;
    if (piecesInOrder(core.pieces).some((piece) => piece.kind === 'product' && usedUp(piece.item))) continue;

    // Optional pieces are picked here, not up front, so the usage cap applies to them as well.
    const pieces = withOptionalSlots(core.pieces, {}, ranked, profile.budgetMaxSEK, (item) => !usedUp(item));
    const look = buildLook(pieces, profile, 'suggested');
    if (look.budget.status !== 'within') continue;

    for (const piece of piecesInOrder(look.pieces)) uses.set(piece.item.id, (uses.get(piece.item.id) ?? 0) + 1);
    chosen.push(look);
  }

  return chosen.sort(byScoreThenId);
}

/**
 * Fills the open slots around the pieces the user locked. The result never
 * exceeds the maximum budget. It lands inside the budget range whenever some
 * combination does; only when none reaches the minimum does it sit under it.
 */
export function completeLook(input: { locked: Slots; candidates: ProductItem[]; profile: StyleProfile }): CompleteResult {
  const { locked, candidates, profile } = input;
  const ranked = rankBySlot(candidates, profile);
  const required = requiredCombinations(locked, ranked);
  if ('emptySlot' in required) return { ok: false, reason: 'no-candidates', slot: required.emptySlot };

  const looks = required.combinations
    .map((pieces) => withOptionalSlots(pieces, locked, ranked, profile.budgetMaxSEK, () => true))
    .filter((pieces) => totalOf(pieces) <= profile.budgetMaxSEK)
    .map((pieces) => buildLook(pieces, profile, 'built'))
    .sort(byScoreThenId);

  const best = looks.find((look) => look.budget.status === 'within') ?? looks[0];
  return best ? { ok: true, look: best } : { ok: false, reason: 'over-budget' };
}

/** How many candidates each slot has, zeros included, to explain an empty feed. */
export function slotCounts(candidates: ProductItem[]): Record<Category, number> {
  const counts = Object.fromEntries(CATEGORIES.map((category) => [category, 0])) as Record<Category, number>;
  for (const item of candidates) counts[item.category] += 1;
  return counts;
}
