'use client';

import type { BuilderState } from '@/lib/builder';
import { useBuilder } from './useBuilder';

/** Loads an existing look into the builder so its pieces can be changed one by one. */
export function EditInBuilderButton({ slots }: { slots: BuilderState['slots'] }) {
  const { dispatch, ready } = useBuilder();
  return (
    <button
      type="button"
      disabled={!ready}
      onClick={() => dispatch({ type: 'replace', slots })}
      className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm hover:bg-secondary disabled:opacity-60"
    >
      Edit in builder
    </button>
  );
}
