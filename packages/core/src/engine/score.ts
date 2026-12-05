import type { Category, OwnedItem, ProductItem, StyleProfile } from '../schema';

export const SCORE_WEIGHTS = { palette: 0.4, style: 0.35, fit: 0.25 } as const;

/** A missing signal is neutral: it neither helps nor counts against the item. */
const NEUTRAL = 0.5;

/** How many shared style tags earn full style credit. */
const STYLE_TAGS_FOR_FULL_CREDIT = 3;

type Scorable = Pick<ProductItem | OwnedItem, 'category' | 'colorTags' | 'styleTags' | 'fitTags'>;

const overlaps = (a: string[], b: string[]): boolean => a.some((tag) => b.includes(tag));

function paletteScore(item: Scorable, profile: StyleProfile): number {
  if (item.colorTags.length === 0) return NEUTRAL;
  return overlaps(item.colorTags, profile.palette) ? 1 : 0;
}

function styleScore(item: Scorable, profile: StyleProfile): number {
  if (profile.styleTags.length === 0) return 0;
  const shared = item.styleTags.filter((tag) => profile.styleTags.includes(tag)).length;
  return Math.min(1, shared / Math.min(STYLE_TAGS_FOR_FULL_CREDIT, profile.styleTags.length));
}

function preferredFits(category: Category, profile: StyleProfile): string[] | null {
  if (category === 'bottom') return profile.trouserCuts;
  if (category === 'top' || category === 'outerwear') return profile.topFits;
  return null;
}

function fitScore(item: Scorable, profile: StyleProfile): number {
  const preferred = preferredFits(item.category, profile);
  if (preferred === null || item.fitTags.length === 0) return NEUTRAL;
  return overlaps(item.fitTags, preferred) ? 1 : 0;
}

/** How well one item suits a profile, from 0 to 1. */
export function scoreItem(item: Scorable, profile: StyleProfile): number {
  return (
    SCORE_WEIGHTS.palette * paletteScore(item, profile) +
    SCORE_WEIGHTS.style * styleScore(item, profile) +
    SCORE_WEIGHTS.fit * fitScore(item, profile)
  );
}
