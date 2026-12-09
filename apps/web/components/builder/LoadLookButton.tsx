'use client';

import type { OutfitLook } from '@stilindex/core';
import { slotsFromLook } from '@/lib/builder';
import { useBuilder } from './useBuilder';

/** Loads a whole curated look into "Your Look", replacing what is there. */
export function LoadLookButton({ look }: { look: OutfitLook }) {
  const { dispatch, ready } = useBuilder();
  return (
    <button
      type="button"
      disabled={!ready}
      onClick={() => dispatch({ type: 'replace', slots: slotsFromLook(look) })}
      className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
    >
      Load into Your Look
    </button>
  );
}
