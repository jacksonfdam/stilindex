import type { ReactNode } from 'react';
import { formatSEK, type OutfitLook } from '@stilindex/core';
import { BudgetChip } from './BudgetChip';

interface LookHeaderProps {
  look: OutfitLook;
  /** Piece ids from the address that could not be found. */
  missing: string[];
  actions?: ReactNode;
}

/** The look's name, what it costs, whether that fits the budget, and anything that went missing. */
export function LookHeader({ look, missing, actions }: LookHeaderProps) {
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h1 id="content" tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {look.title}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <BudgetChip budget={look.budget} />
          <p className="price text-2xl font-semibold">
            <span className="sr-only">Total </span>
            {formatSEK(look.totalSEK)}
          </p>
        </div>
      </div>
      {look.matchReasons.length > 0 && (
        <ul role="list" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {look.matchReasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      {missing.length > 0 && (
        <p role="status" className="rounded-md border border-warning/60 px-3 py-2 text-sm text-warning">
          {missing.length === 1 ? '1 piece is' : `${missing.length} pieces are`} no longer listed and{' '}
          {missing.length === 1 ? 'was' : 'were'} left out: <span className="price">{missing.join(', ')}</span>
        </p>
      )}
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
