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

/** Words that mean the same thing for the purpose of an exclusion, in their singular form. */
const SYNONYM_GROUPS: string[][] = [
  ['skinny', 'slim fit'],
  ['tee', 't-shirt', 'tshirt'],
  ['band', 'merch', 'tour'],
  ['logo', 'logotype', 'branded'],
  ['jeans', 'denim'],
];

/**
 * Garment names that are already plural. Trimming their "s" would turn
 * "shorts" into "short" and "boots" into "boot", which are different words
 * ("short sleeve", "boot cut").
 */
const PLURAL_ONLY = new Set([
  'shorts', 'jeans', 'boots', 'sneakers', 'chinos', 'trousers', 'pants', 'leggings', 'joggers', 'sandals', 'loafers',
  'trainers', 'byxor', 'skor', 'kangor',
]);

const GROUPS = SYNONYM_GROUPS.map((group) => group.map(normalizeText));

/** A word as written, and its singular when it has one. */
function baseForms(word: string): string[] {
  const singular = word.length > 3 && word.endsWith('s') && !PLURAL_ONLY.has(word) ? [word.slice(0, -1)] : [];
  return [word, ...singular];
}

/** Every spelling that counts as a match for one word of an exclusion: itself, its synonyms, and their plurals. */
function variantsOf(word: string): string[] {
  const forms = baseForms(word);
  const group = GROUPS.find((candidates) => forms.some((form) => candidates.includes(form)));
  const singulars = [...new Set([...forms, ...(group ?? [])])];
  return [...new Set(singulars.flatMap((form) => [form, `${form}s`]))];
}

/**
 * True when every meaningful word of the phrase, or one of its synonyms,
 * appears as a whole word in the item's title, brand or tags.
 * This reads text only: it cannot see the garment.
 */
export function matchesExclusion(item: Taggable, phrase: string): boolean {
  const words = normalizeText(phrase)
    .split(' ')
    .filter((word) => word !== '' && !FILLER_WORDS.has(word));
  if (words.length === 0) return false;

  const haystack = ` ${normalizeText(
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
