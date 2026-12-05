import type { PageResult } from '../types';

export type BlockVerdict = { blocked: true; reason: string } | { blocked: false };

/** Statuses with which a site says "not you" or "not now". */
const REFUSAL_STATUSES = new Set([401, 403, 407, 429, 503]);

/** Text that challenge and refusal pages show. */
const CHALLENGE_MARKERS = [
  'px-captcha',
  'cf-challenge',
  'challenge-platform',
  'Pardon Our Interruption',
  'Access Denied',
  'are you a robot',
  'är du en robot',
  'unusual traffic',
  'verify you are human',
  'captcha-delivery',
];

/** A page with at least this many prices is showing products, whatever else it mentions. */
const PRICES_THAT_MEAN_A_LISTING = 3;

const PRICE = /\d[\d\s.,]*\s*(?:kr|sek|:-)|"price"\s*:/gi;

/** Below this size, a page with no links is not a store page. */
const NEAR_EMPTY_LENGTH = 2000;

/**
 * Decides whether a store refused the request. A refusal often arrives with
 * status 200, or through a backend that reports no status, so the page
 * itself is read as well. Being blocked is reported to the user as blocked;
 * it must never look like a store with no products.
 */
export function detectBlock(page: PageResult): BlockVerdict {
  if (page.status !== null && REFUSAL_STATUSES.has(page.status)) {
    return { blocked: true, reason: `The store answered ${page.status}.` };
  }

  const showsProducts = (page.html.match(PRICE)?.length ?? 0) >= PRICES_THAT_MEAN_A_LISTING;
  if (!showsProducts) {
    const lower = page.html.toLowerCase();
    const marker = CHALLENGE_MARKERS.find((candidate) => lower.includes(candidate.toLowerCase()));
    if (marker) return { blocked: true, reason: `The store showed a challenge page ("${marker}").` };
    if (page.html.length < NEAR_EMPTY_LENGTH && !/<a\s/i.test(page.html)) {
      return { blocked: true, reason: 'The store returned an almost empty page.' };
    }
  }
  return { blocked: false };
}
