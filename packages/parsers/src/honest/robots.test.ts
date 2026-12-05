import { expect, it } from 'vitest';
import { crawlDelayMs, isAllowedByRobots, parseRobots } from './robots';

// Rules quoted from the three stores inspected on 2026-12-05.
const hm = parseRobots(
  'User-agent: *\nDisallow: */search-results.html*\nDisallow: /*.product-article-\nDisallow: /reviews/\nDisallow: /m/\n\nUser-agent: Baiduspider\nDisallow: /\n',
);

it('applies the wildcard group and ignores groups for named bots', () => {
  expect(isAllowedByRobots(hm, '/sv_se/herr/produkter/jeans.html?page=2')).toBe(true);
  expect(isAllowedByRobots(hm, '/sv_se/search-results.html?q=x')).toBe(false);
  expect(isAllowedByRobots(hm, '/reviews/1')).toBe(false);
  expect(isAllowedByRobots(hm, '/sv_se/x.product-article-1')).toBe(false);
});

it('handles rules on query strings and paths anywhere in the URL', () => {
  const gina = parseRobots('User-agent: *\nSitemap: https://www.ginatricot.com/sitemap.xml\n\nDisallow: */search/\nDisallow: *?sort\nDisallow: */api/*\nDisallow: */checkout');
  expect(isAllowedByRobots(gina, '/se/klader/knitted')).toBe(true);
  expect(isAllowedByRobots(gina, '/se/klader/knitted?sort=price')).toBe(false);
  expect(isAllowedByRobots(gina, '/se/api/products')).toBe(false);
});

it('lets the longer rule win, Allow win a tie, and $ anchor the end', () => {
  const mixed = parseRobots('User-agent: *\nDisallow: /a\nAllow: /a/public$\n');
  expect(isAllowedByRobots(mixed, '/a/public')).toBe(true);
  expect(isAllowedByRobots(mixed, '/a/public/x')).toBe(false);
  const tie = parseRobots('User-agent: *\nDisallow: /b\nAllow: /b\n');
  expect(isAllowedByRobots(tie, '/b/x')).toBe(true);
});

it('shares rules between consecutive user-agent lines', () => {
  const shared = parseRobots('User-agent: SomeBot\nUser-agent: *\nDisallow: /private\n');
  expect(isAllowedByRobots(shared, '/private/x')).toBe(false);
});

it('allows everything when there are no rules or an empty Disallow', () => {
  expect(isAllowedByRobots(parseRobots(''), '/anything')).toBe(true);
  expect(isAllowedByRobots(parseRobots('User-agent: *\nDisallow:\n'), '/anything')).toBe(true);
});

it('disallows everything under Disallow: /', () => {
  expect(isAllowedByRobots(parseRobots('User-agent: *\nDisallow: /'), '/anything')).toBe(false);
});

it('reads Crawl-delay', () => {
  expect(crawlDelayMs(parseRobots('User-agent: *\nCrawl-delay: 5'))).toBe(5000);
  expect(crawlDelayMs(parseRobots('User-agent: *\nCrawl-delay: soon'))).toBeNull();
  expect(crawlDelayMs(hm)).toBeNull();
});

it('survives junk and comments', () => {
  expect(() => parseRobots('\u0000<html>not robots</html>\nDisallow\n# comment\nUser-agent: * # all\nDisallow: /x # why')).not.toThrow();
  expect(isAllowedByRobots(parseRobots('User-agent: * # all\nDisallow: /x # why'), '/x/1')).toBe(false);
});
