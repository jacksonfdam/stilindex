import { describe, expect, it } from 'vitest';
import { assertAllowedUrl } from '../honest/allowlist';
import { jackjonesParser } from './jackjones';

describe('Jack & Jones parser', () => {
  it('stays labelled not inspected', () => {
    expect(jackjonesParser.inspection).toBe('uninspected');
  });

  it('knows the men’s category pages on its own host', () => {
    expect(jackjonesParser.listingUrls('men', 'bottom')).toEqual([
      'https://www.jackjones.com/en-se/jeans',
      'https://www.jackjones.com/en-se/trousers',
    ]);
    for (const url of jackjonesParser.listingUrls('men', 'top') as string[]) {
      expect(assertAllowedUrl('jackjones', url).host).toBe('www.jackjones.com');
    }
  });

  it('crawls the women’s department from the JJXX line', () => {
    const urls = jackjonesParser.listingUrls('women', 'bottom') as string[];
    expect(urls).toContain('https://www.jackjones.com/en-se/jjxx/skirts');
    for (const url of urls) expect(url.startsWith('https://www.jackjones.com/en-se/jjxx/')).toBe(true);
  });
});
