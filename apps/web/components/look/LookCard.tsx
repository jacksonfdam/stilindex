import Link from 'next/link';
import { CATEGORIES, formatSEK, STORE_IDS, type OutfitLook } from '@stilindex/core';
import { LoadLookButton } from '@/components/builder/LoadLookButton';
import { BudgetChip } from './BudgetChip';
import { PieceTile } from './PieceTile';
import { TryOnLink } from './TryOnLink';

/** A suggested look in the feed: its pieces, what it costs and whether that fits the budget. */
export function LookCard({ look, position }: { look: OutfitLook; position: number }) {
  const pieces = CATEGORIES.flatMap((category) => {
    const piece = look.pieces[category];
    return piece ? [piece] : [];
  });
  const ids = pieces.map((piece) => piece.item.id);
  const headingId = `look-${look.id}`;

  return (
    <article aria-labelledby={headingId} className="rounded-xl border bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id={headingId} className="text-lg font-semibold tracking-tight">
              {look.title}
            </h2>
            <BudgetChip budget={look.budget} />
          </div>
          {look.matchReasons.length > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">{look.matchReasons.join(', ')}</p>
          )}
        </div>
        <p className="price text-xl font-semibold">
          <span className="sr-only">Total </span>
          {formatSEK(look.totalSEK)}
        </p>
      </header>

      <ul role="list" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-4">
        {pieces.map((piece) => (
          <PieceTile key={piece.item.id} piece={piece} />
        ))}
      </ul>

      <footer className="mt-4 flex flex-wrap items-center gap-3 border-t pt-4">
        <LoadLookButton look={look} />
        <Link
          href={`/stores?pieces=${encodeURIComponent(ids.join(','))}`}
          className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm font-medium hover:bg-secondary"
        >
          Compare {STORE_IDS.length} stores<span className="sr-only">: {look.title}</span>
        </Link>
        <div className="ml-auto">
          <TryOnLink look={look} pieceIds={ids} />
        </div>
      </footer>
    </article>
  );
}
