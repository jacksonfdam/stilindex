import { CATEGORIES, type Category, type LookPiece, type OutfitLook, type StyleProfile } from '../schema';
import { budgetVerdict } from './budget';
import { scoreItem } from './score';

/** The pieces of a look, at most one per category. */
export type Slots = Partial<Record<Category, LookPiece>>;

/** Weight of each cohesion signal (shared colour, shared style) on top of the mean item score. */
const COHESION_WEIGHT = 0.1;

const MAX_REASONS = 3;

/**
 * A stable id for a set of pieces, independent of their order.
 * 32-bit FNV-1a in plain TypeScript so it also runs in the browser.
 */
export function lookId(pieceIds: string[]): string {
  const text = [...pieceIds].sort().join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `lk_${hash.toString(16).padStart(8, '0')}`;
}

/** The pieces of a look in display order. */
export function piecesInOrder(pieces: Slots): LookPiece[] {
  return CATEGORIES.flatMap((category) => {
    const piece = pieces[category];
    return piece ? [piece] : [];
  });
}

export const piecePrice = (piece: LookPiece): number => (piece.kind === 'product' ? piece.item.priceSEK : 0);

/** The most frequent tag across the pieces and the share of pieces carrying it; ties go to the alphabetically first. */
function mostCommon(tagLists: string[][]): { tag: string; share: number } | null {
  const counts = new Map<string, number>();
  for (const tags of tagLists) {
    for (const tag of new Set(tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  let best: { tag: string; count: number } | null = null;
  for (const [tag, count] of [...counts].sort(([a], [b]) => a.localeCompare(b))) {
    if (!best || count > best.count) best = { tag, count };
  }
  return best ? { tag: best.tag, share: best.count / tagLists.length } : null;
}

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function matchReasons(ordered: LookPiece[], profile: StyleProfile): string[] {
  const reasons: string[] = [];

  const coloured = ordered.filter((piece) => piece.item.colorTags.length > 0);
  const inPalette = coloured.filter((piece) => piece.item.colorTags.some((tag) => profile.palette.includes(tag)));
  if (coloured.length > 0 && inPalette.length === coloured.length) {
    reasons.push('Every piece is in your palette');
  } else if (inPalette.length > 0) {
    reasons.push(`${inPalette.length} of ${ordered.length} pieces in your palette`);
  }

  const preferredFit = (category: Category, preferred: string[]): string | undefined =>
    ordered.find((piece) => piece.item.category === category)?.item.fitTags.find((tag) => preferred.includes(tag));
  const trouserFit = preferredFit('bottom', profile.trouserCuts);
  if (trouserFit) reasons.push(`${capitalise(trouserFit)} trousers, as you prefer`);
  const topFit = preferredFit('top', profile.topFits);
  if (topFit) reasons.push(`${capitalise(topFit)} top, as you prefer`);

  const owned = ordered.filter((piece) => piece.kind === 'owned').length;
  if (owned > 0) reasons.push(`Built around ${owned} ${owned === 1 ? 'piece' : 'pieces'} you own`);

  return reasons.slice(0, MAX_REASONS);
}

/** Turns a set of pieces into a look with its total, budget verdict, score, title and reasons. */
export function buildLook(pieces: Slots, profile: StyleProfile, origin: OutfitLook['origin']): OutfitLook {
  const ordered = piecesInOrder(pieces);
  const totalSEK = ordered.reduce((sum, piece) => sum + piecePrice(piece), 0);

  const colour = mostCommon(ordered.map((piece) => piece.item.colorTags));
  const style = mostCommon(ordered.map((piece) => piece.item.styleTags));
  const meanItemScore =
    ordered.length === 0 ? 0 : ordered.reduce((sum, piece) => sum + scoreItem(piece.item, profile), 0) / ordered.length;

  return {
    id: lookId(ordered.map((piece) => piece.item.id)),
    title: `${style ? capitalise(style.tag) : 'Everyday'} · ${colour ? capitalise(colour.tag) : 'Mixed'}`,
    origin,
    pieces,
    totalSEK,
    budget: budgetVerdict(totalSEK, profile.budgetMinSEK, profile.budgetMaxSEK),
    score: meanItemScore + COHESION_WEIGHT * (colour?.share ?? 0) + COHESION_WEIGHT * (style?.share ?? 0),
    matchReasons: matchReasons(ordered, profile),
    alternatives: {},
  };
}
