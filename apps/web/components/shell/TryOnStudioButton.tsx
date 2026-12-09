'use client';

import Link from 'next/link';
import { useBuilder } from '@/components/builder/useBuilder';
import { builderPieces } from '@/lib/builder';

/**
 * Top-bar link into the Try-on Studio. It carries whatever is in the builder;
 * with an empty builder it opens the studio's own refusal page.
 */
export function TryOnStudioButton() {
  const { state, ready } = useBuilder();
  const ids = ready ? builderPieces(state).map(({ slot }) => slot.id) : [];
  const href = ids.length > 0 ? `/studio?pieces=${encodeURIComponent(ids.join(','))}` : '/studio';

  return (
    <Link
      href={href}
      className="inline-flex min-h-9 items-center gap-2 rounded-full border border-input px-3 text-sm font-medium hover:bg-secondary"
    >
      <span aria-hidden="true">⇪</span>
      Try-on Studio
    </Link>
  );
}
