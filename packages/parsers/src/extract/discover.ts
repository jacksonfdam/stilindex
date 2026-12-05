import { load } from 'cheerio';
import { normalizeText, type Category, type Department, type StoreId } from '@stilindex/core';
import { isAllowedUrl } from '../honest/allowlist';

/** Words that name a category in a store's navigation, Swedish and English. */
const CATEGORY_WORDS: Record<Category, string[]> = {
  top: ['t-shirts', 't-shirt', 'tshirts', 'tröjor', 'skjortor', 'shirts', 'hoodies', 'toppar', 'tops', 'stickat', 'knitwear'],
  bottom: ['jeans', 'byxor', 'trousers', 'pants'],
  outerwear: ['jackor', 'jackets', 'rockar', 'kappor', 'ytterplagg', 'outerwear', 'coats'],
  footwear: ['skor', 'shoes', 'sneakers', 'kängor', 'boots'],
  accessory: ['accessoarer', 'accessories', 'väskor', 'bags'],
};

const DEPARTMENT_WORDS: Record<'men' | 'women', string[]> = {
  men: ['herr', 'herrkläder', 'man', 'men', 'mens'],
  women: ['dam', 'damkläder', 'kvinna', 'women', 'womens'],
};

/** How many category pages to take per category. */
const PER_CATEGORY = 2;

const words = (list: string[]): string[][] => list.map((word) => normalizeText(word).split(' '));

/** True when the tokens contain the word sequence. Short words must match exactly; longer ones may start a compound. */
function mentions(tokens: string[], sequences: string[][]): boolean {
  return sequences.some((sequence) =>
    tokens.some((_, start) =>
      sequence.every((word, offset) => {
        const token = tokens[start + offset];
        if (token === undefined) return false;
        return word.length <= 3 ? token === word : token === word || token.startsWith(word);
      }),
    ),
  );
}

/**
 * Finds a store's category pages for one category from the links on a page,
 * usually its entry page. Nothing is guessed: a link is taken only if its
 * address or text names the category, belongs to the asked department and
 * stays on the store's own host. Shortest address first, since the main
 * category page has a shorter path than its sub-categories.
 */
export function discoverListingUrls(
  html: string,
  baseUrl: string,
  storeId: StoreId,
  department: Department,
  category: Category,
): string[] {
  const $ = load(html);
  const wanted = words(CATEGORY_WORDS[category]);
  const found = new Map<string, number>();

  const links: { address: string; pathname: string; pathTokens: string[]; text: string }[] = [];
  $('a[href]').each((_, element) => {
    const href = $(element).attr('href');
    if (!href) return;
    let url: URL;
    try {
      url = new URL(href, baseUrl);
    } catch {
      return;
    }
    url.hash = '';
    const address = url.toString();
    if (!isAllowedUrl(storeId, address)) return;
    const pathTokens = normalizeText(decodeURIComponent(url.pathname)).split(' ');
    links.push({ address, pathname: url.pathname, pathTokens, text: $(element).text() });
  });

  // A store that sells to one department (a womenswear-only label) never names it
  // in its links. Only when some link names a department is the filter applied.
  const anyDepartment = words([...DEPARTMENT_WORDS.men, ...DEPARTMENT_WORDS.women]);
  const storeNamesDepartments = links.some((link) => mentions(link.pathTokens, anyDepartment));

  for (const { address, pathname, pathTokens, text } of links) {
    const tokens = [...pathTokens, ...normalizeText(text).split(' ')];
    if (!mentions(tokens, wanted)) continue;

    if (department !== 'all' && storeNamesDepartments) {
      const other = department === 'men' ? 'women' : 'men';
      if (!mentions(pathTokens, words(DEPARTMENT_WORDS[department]))) continue;
      if (mentions(pathTokens, words(DEPARTMENT_WORDS[other]))) continue;
    }
    found.set(address, pathname.length);
  }

  return [...found.entries()]
    .sort(([a, aLength], [b, bLength]) => aLength - bLength || a.localeCompare(b))
    .slice(0, PER_CATEGORY)
    .map(([address]) => address);
}
