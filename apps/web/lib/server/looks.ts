import { attachOffers, buildLook, type OutfitLook, type Slots } from '@stilindex/core';
import type { Context } from './context';

export interface ResolvedLook {
  /** Null only when none of the ids could be found. */
  look: OutfitLook | null;
  /** Ids that no longer exist, or that would put a second piece in a slot. */
  missing: string[];
}

/**
 * Rebuilds a look from the piece ids in its address. Looks are never stored:
 * the ids are the look. An id that has disappeared since (after a new crawl,
 * or because an owned item was removed) is reported instead of failing the page.
 */
export function resolveLook(
  ids: string[],
  ctx: Pick<Context, 'catalog' | 'candidates' | 'owned' | 'profile'>,
): ResolvedLook {
  const products = new Map(ctx.catalog.map((item) => [item.id, item]));
  const owned = new Map(ctx.owned.map((item) => [item.id, item]));

  const pieces: Slots = {};
  const missing: string[] = [];

  for (const id of ids) {
    const product = products.get(id);
    const ownedItem = owned.get(id);
    const category = product?.category ?? ownedItem?.category;
    if (!category || pieces[category]) {
      missing.push(id);
      continue;
    }
    pieces[category] = product
      ? { kind: 'product', item: product, locked: false }
      : { kind: 'owned', item: ownedItem!, locked: true };
  }

  if (Object.keys(pieces).length === 0) return { look: null, missing };
  // The same item may be anywhere in the catalog; similar items are suggestions and respect the profile.
  return { look: attachOffers(buildLook(pieces, ctx.profile, 'built'), ctx.catalog, ctx.candidates), missing };
}
