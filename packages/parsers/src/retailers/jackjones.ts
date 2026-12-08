import { makeGenericParser } from './generic';

/**
 * Jack & Jones. This store's pages could not be opened while the parsers were
 * written, so it runs on the generic parser and is labelled "not inspected"
 * until someone verifies a crawl and writes a store-specific parser.
 */
export const jackjonesParser = makeGenericParser({
  storeId: 'jackjones',
  preferredRunners: ['obscura', 'agent-browser', 'cloudflare'],
});
