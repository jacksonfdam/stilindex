import { CATEGORIES, type Department } from '@stilindex/core';
import type { RawProduct, RetailerParser } from '../types';

type Node = Record<string, unknown>;

export const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value);

export const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

export const number = (value: unknown): number | null => {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
};

/** Follows a path of keys into nested data. Undefined as soon as a step is missing. */
export function dig(value: unknown, path: string[]): unknown {
  let current = value;
  for (const key of path) {
    if (!isNode(current)) return undefined;
    current = current[key];
  }
  return current;
}

/** The same listing address with its page number set. */
export function withPageParam(listingUrl: string, page: number, name = 'page'): string {
  const url = new URL(listingUrl);
  url.searchParams.set(name, String(page));
  return url.toString();
}

/** What a structured backend is asked for when it reads a listing page. */
export const STRUCTURED_PROMPT =
  'List every product shown on this page of a Swedish clothing store. For each give its title, brand, price in SEK as a number, ' +
  'the original price in SEK if it is reduced, the absolute link to its product page and the absolute link to its image. ' +
  'Only report what the page shows; leave a field null when it is not there. ' +
  'If the page is an error, a challenge, a CAPTCHA or otherwise refuses access, set refused to true, say in reason what it showed, ' +
  'and do not try to get past it.';

/** The JSON schema of the answer a structured backend must give. */
export const STRUCTURED_SCHEMA = {
  type: 'object',
  required: ['refused', 'products'],
  properties: {
    refused: { type: 'boolean' },
    reason: { type: ['string', 'null'] },
    products: {
      type: 'array',
      items: {
        type: 'object',
        required: ['title', 'url'],
        properties: {
          sku: { type: ['string', 'null'] },
          url: { type: 'string' },
          title: { type: 'string' },
          brand: { type: ['string', 'null'] },
          priceSEK: { type: ['number', 'null'] },
          originalPriceSEK: { type: ['number', 'null'] },
          imageUrl: { type: ['string', 'null'] },
          colour: { type: ['string', 'null'] },
        },
      },
    },
  },
} as const;

export type { Node, RawProduct };

/** True when crawling this store for a department means reading its entry page to find category pages. */
export function needsDiscovery(parser: Pick<RetailerParser, 'listingUrls'>, department: Department): boolean {
  return CATEGORIES.some((category) => parser.listingUrls(department, category) === 'discover');
}
