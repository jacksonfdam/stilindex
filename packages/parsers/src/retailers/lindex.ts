import type { RetailerParser } from '../types';
import { makeGenericParser } from './generic';

/**
 * Lindex. Its home page was saved by a crawl on 2026-12-08: the store sells
 * women's, children's and baby clothing, underwear and beauty, and has no
 * men's section, so a men's crawl has nothing to read.
 *
 * No listing page has been seen yet, so women's pages still run on the
 * generic parser and the store stays labelled "not inspected".
 */
const generic = makeGenericParser({
  storeId: 'lindex',
  preferredRunners: ['obscura', 'agent-browser', 'cloudflare'],
});

export const lindexParser: RetailerParser = {
  ...generic,
  listingUrls: (department, category) => (department === 'men' ? [] : generic.listingUrls(department, category)),
};
