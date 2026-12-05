import { load } from 'cheerio';

/** The next page as the page itself declares it (`rel="next"`), or null. */
export function nextPageFromLinks(html: string, currentUrl: string): string | null {
  const $ = load(html);
  const href = $('link[rel="next"]').attr('href') ?? $('a[rel="next"]').attr('href');
  if (!href) return null;
  try {
    return new URL(href, currentUrl).toString();
  } catch {
    return null;
  }
}
