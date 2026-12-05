import type { ProductItem, StyleProfile } from '../schema';
import { normalizeText } from '../tags';

/** The text an exclusion is matched against. */
export interface Taggable {
  title: string;
  brand: string;
  fitTags: string[];
  colorTags: string[];
  styleTags: string[];
}

/** Words in an exclusion phrase that carry no meaning of their own. */
const FILLER_WORDS = new Set(['no', 'large', 'big', 'huge', 'any']);

/** Words that mean the same thing for the purpose of an exclusion. */
const SYNONYM_GROUPS: string[][] = [
  ['skinny', 'slim fit'],
  ['tee', 't-shirt', 'tshirt'],
  ['band', 'merch', 'tour'],
  ['logo', 'logotype', 'branded'],
  ['jeans', 'denim'],
];

/** Drops a plural "s" so "tees" and "tee" compare equal. Applied to both sides of a match. */
const singular = (word: string): string => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word);

const comparable = (text: string): string => normalizeText(text).split(' ').filter(Boolean).map(singular).join(' ');

const COMPARABLE_GROUPS = SYNONYM_GROUPS.map((group) => group.map(comparable));

const variantsOf = (word: string): string[] => COMPARABLE_GROUPS.find((group) => group.includes(word)) ?? [word];

/**
 * True when every meaningful word of the phrase, or one of its synonyms,
 * appears as a whole word in the item's title, brand or tags.
 * This reads text only: it cannot see the garment.
 */
export function matchesExclusion(item: Taggable, phrase: string): boolean {
  const words = comparable(phrase)
    .split(' ')
    .filter((word) => word !== '' && !FILLER_WORDS.has(word));
  if (words.length === 0) return false;

  const haystack = ` ${comparable(
    [item.title, item.brand, ...item.fitTags, ...item.colorTags, ...item.styleTags].join(' '),
  )} `;
  return words.every((word) => variantsOf(word).some((variant) => haystack.includes(` ${variant} `)));
}

/** Keeps products that are in stock, fit the profile's department and break no exclusion. */
export function filterCandidates(items: ProductItem[], profile: StyleProfile): ProductItem[] {
  return items.filter((item) => {
    if (!item.inStock) return false;
    const departmentFits =
      profile.department === 'all' || item.department === 'all' || item.department === profile.department;
    if (!departmentFits) return false;
    return !profile.exclusions.some((phrase) => matchesExclusion(item, phrase));
  });
}
