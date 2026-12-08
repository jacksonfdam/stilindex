import { CATEGORIES, type Category, type OutfitLook } from '@stilindex/core';

export interface PlannedPiece {
  category: Category;
  title: string;
  /** A product's picture goes to fal.ai as its store link (the local model gets its id); an owned item's photo is uploaded from this machine. */
  image: { kind: 'product'; id: string; url: string } | { kind: 'owned'; id: string };
}

export type TryOnPlan = { ok: true; pieces: PlannedPiece[] } | { ok: false; reason: 'sample' | 'empty' };

export const REFUSAL_TEXT: Record<'sample' | 'empty', string> = {
  sample: 'Try-on needs real products: sample pictures are drawings, not garment photos. Crawl a store first.',
  empty: 'This look has no pieces to try on.',
};

/** Whether a look can be tried on, and the pieces in dressing order with where their pictures come from. */
export function tryOnPlan(look: OutfitLook): TryOnPlan {
  const pieces: PlannedPiece[] = [];
  for (const category of CATEGORIES) {
    const piece = look.pieces[category];
    if (!piece) continue;
    if (piece.kind === 'product') {
      if (piece.item.source === 'sample') return { ok: false, reason: 'sample' };
      pieces.push({ category, title: piece.item.title, image: { kind: 'product', id: piece.item.id, url: piece.item.imageUrl } });
    } else {
      pieces.push({ category, title: piece.item.title, image: { kind: 'owned', id: piece.item.id } });
    }
  }
  return pieces.length === 0 ? { ok: false, reason: 'empty' } : { ok: true, pieces };
}
