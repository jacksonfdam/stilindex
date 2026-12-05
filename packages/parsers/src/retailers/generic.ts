import type { RunnerId, StoreId } from '@stilindex/core';
import { productsFromDom } from '../extract/dom';
import { productsFromEmbeddedJson, readAllJsonScripts } from '../extract/embedded';
import { detailFromJsonLd, productsFromJsonLd } from '../extract/jsonld';
import { nextPageFromLinks } from '../extract/pagination';
import type { RawProduct, RetailerParser } from '../types';
import { STRUCTURED_PROMPT } from './shared';

/**
 * A parser for a store whose pages have not been looked at. It assumes
 * nothing about the store: category pages are found from the links on the
 * entry page, products are read from whatever structured data the page
 * offers, and only a next page the page itself declares is followed.
 * It is a best effort and is labelled "not inspected" wherever it shows.
 */
export function makeGenericParser(options: { storeId: StoreId; preferredRunners: RunnerId[] }): RetailerParser {
  return {
    storeId: options.storeId,
    inspection: 'uninspected',
    preferredRunners: options.preferredRunners,

    listingUrls: () => 'discover',

    pageUrl: (_listingUrl, _page, previous) => nextPageFromLinks(previous.html, previous.finalUrl),

    parseListing(page) {
      const structured = productsFromJsonLd(page.html);
      if (structured.length > 0) return structured;

      let embedded: RawProduct[] = [];
      for (const value of readAllJsonScripts(page.html)) {
        const found = productsFromEmbeddedJson(value);
        if (found.length > embedded.length) embedded = found;
      }
      if (embedded.length > 0) return embedded;

      return productsFromDom(page.html);
    },

    parseProduct: (page) => detailFromJsonLd(page.html),
    structuredPrompt: STRUCTURED_PROMPT,
  };
}
