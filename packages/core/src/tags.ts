import { CATEGORIES, type Category } from './schema';
import { CATEGORY_KEYWORDS, COLOR_KEYWORDS, FIT_KEYWORDS, STYLE_KEYWORDS } from './vocab';

/** Lower-cases, strips diacritics and turns everything but letters and digits into single spaces. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface KeywordEntry {
  keyword: string;
  tag: string;
}

/** Flattens a vocabulary into normalised keywords, longest first so the most specific one wins. */
function keywordEntries(vocabulary: Record<string, readonly string[]>): KeywordEntry[] {
  return Object.entries(vocabulary)
    .flatMap(([tag, keywords]) => keywords.map((keyword) => ({ keyword: normalizeText(keyword), tag })))
    .sort((a, b) => b.keyword.length - a.keyword.length);
}

const COLOR_ENTRIES = keywordEntries(COLOR_KEYWORDS);
const FIT_ENTRIES = keywordEntries(FIT_KEYWORDS);
const STYLE_ENTRIES = keywordEntries(STYLE_KEYWORDS);

/**
 * Finds whole-word keyword matches. A matched span is consumed, so "dark grey"
 * does not also count as "grey". Tags come back in vocabulary order.
 */
function matchTags(normalized: string, entries: KeywordEntry[], vocabulary: Record<string, unknown>): string[] {
  let remaining = ` ${normalized} `;
  const found = new Set<string>();
  for (const { keyword, tag } of entries) {
    const needle = ` ${keyword} `;
    if (!remaining.includes(needle)) continue;
    found.add(tag);
    remaining = remaining.split(needle).join('  ');
  }
  return Object.keys(vocabulary).filter((tag) => found.has(tag));
}

export interface DerivedTags {
  fitTags: string[];
  colorTags: string[];
  styleTags: string[];
}

/** Reads fit, colour and style tags out of Swedish or English product text. */
export function deriveTags(text: string): DerivedTags {
  const normalized = normalizeText(text);
  return {
    fitTags: matchTags(normalized, FIT_ENTRIES, FIT_KEYWORDS),
    colorTags: matchTags(normalized, COLOR_ENTRIES, COLOR_KEYWORDS),
    styleTags: matchTags(normalized, STYLE_ENTRIES, STYLE_KEYWORDS),
  };
}

const SUFFIX_MIN_LENGTH = 5;

const CATEGORY_ENTRIES = CATEGORIES.flatMap((category) =>
  CATEGORY_KEYWORDS[category].map((keyword) => ({ keyword: normalizeText(keyword), category })),
);

function categoryOfWord(word: string): Category | null {
  for (const { keyword, category } of CATEGORY_ENTRIES) {
    if (word === keyword) return category;
    if (keyword.length >= SUFFIX_MIN_LENGTH && word.endsWith(keyword)) return category;
  }
  return null;
}

/** Words after which a title describes a detail, not the garment: "jeans med bälte", "väska i nylon". */
const DETAIL_STARTS = new Set(['med', 'with', 'i', 'in', 'for', 'och', 'and', 'av', 'of']);

/**
 * Decides a garment's category from its text. A title names the garment
 * last ("cargo jacket", "boot cut jeans") and adds details after a
 * preposition, so the last garment word before the first preposition wins.
 * Null when no garment word is found.
 */
export function deriveCategory(text: string): Category | null {
  const words = normalizeText(text).split(' ');
  const detailAt = words.findIndex((word, index) => index > 0 && DETAIL_STARTS.has(word));
  const head = detailAt === -1 ? words : words.slice(0, detailAt);

  for (let index = head.length - 1; index >= 0; index -= 1) {
    const category = categoryOfWord(head[index]!);
    if (category) return category;
  }
  return null;
}
