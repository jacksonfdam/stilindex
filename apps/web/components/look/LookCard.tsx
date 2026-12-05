import Link from 'next/link';
import { CATEGORIES, formatSEK, type OutfitLook } from '@stilindex/core';
import { lookHref } from '@/lib/pieces';
import { BudgetChip } from './BudgetChip';
import { PieceTile } from './PieceTile';

/** A suggested look in the feed: its pieces, what it costs and whether that fits the budget. */
export function LookCard({ look, position }: { look: OutfitLook; position: number }) {
  const pieces = CATEGORIES.flatMap((category) => {
    const piece = look.pieces[category];
    return piece ? [piece] : [];
  });
  const headingId = `look-${look.id}`;

  return (
    <article aria-labelledby={headingId} className="rounded-lg border bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="price text-xs text-muted-foreground">LOOK {String(position).padStart(2, '0')}</p>
          <h2 id={headingId} className="text-lg font-semibold tracking-tight">
            {look.title}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <BudgetChip budget={look.budget} />
          <p className="price text-xl font-semibold">
            <span className="sr-only">Total </span>
            {formatSEK(look.totalSEK)}
          </p>
        </div>
      </header>

      <ul role="list" className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3 sm:gap-4">
        {pieces.map((piece) => (
          <PieceTile key={piece.item.id} piece={piece} />
        ))}
      </ul>

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <ul role="list" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {look.matchReasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        <Link
          href={lookHref(pieces.map((piece) => piece.item.id))}
          className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm font-medium hover:bg-secondary"
        >
          Compare stores<span className="sr-only">: {look.title}</span>
        </Link>
      </footer>
    </article>
  );
}
