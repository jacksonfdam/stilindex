import { makeGenericParser } from './generic';

/**
 * Brothers. This store's pages could not be opened while the parsers were
 * written, so it runs on the generic parser and is labelled "not inspected"
 * until someone verifies a crawl and writes a store-specific parser.
 */
export const brothersParser = makeGenericParser({
  storeId: 'brothers',
  preferredRunners: ['cloudflare', 'browser-use', 'agent-browser'],
});
