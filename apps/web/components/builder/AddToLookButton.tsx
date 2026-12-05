'use client';

import type { Category } from '@stilindex/core';
import type { BuilderSlot } from '@/lib/builder';
import { useBuilder } from './useBuilder';

interface AddToLookButtonProps {
  category: Category;
  /** The piece this button adds. `locked` is ignored: a piece the user picks is always kept. */
  piece: Omit<BuilderSlot, 'locked'>;
}

/** Puts a product (or an owned item) into its slot of the look being built, or takes it out again. */
export function AddToLookButton({ category, piece }: AddToLookButtonProps) {
  const { state, dispatch, ready } = useBuilder();
  const inLook = state.slots[category]?.id === piece.id;

  return (
    <button
      type="button"
      aria-pressed={inLook}
      disabled={!ready}
      onClick={() =>
        dispatch(inLook ? { type: 'remove', category } : { type: 'add', category, slot: { ...piece, locked: true } })
      }
      className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 aria-pressed:bg-secondary aria-pressed:text-primary disabled:opacity-60"
    >
      {inLook ? '✓ In your look' : 'Add to look'}
      <span className="sr-only">: {piece.label}</span>
    </button>
  );
}
