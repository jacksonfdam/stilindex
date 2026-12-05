import { formatSEK, type BudgetVerdict } from '@stilindex/core';

const STYLES: Record<BudgetVerdict['status'], string> = {
  within: 'border-primary/60 text-primary',
  under: 'border-border text-muted-foreground',
  over: 'border-warning/70 text-warning',
};

/** The wording for a budget verdict, shared by the chip and the builder's meter. */
export function budgetLabel(budget: BudgetVerdict): string {
  if (budget.status === 'within') return 'Within budget';
  if (budget.status === 'under') return `${formatSEK(budget.deltaSEK)} under minimum`;
  return `${formatSEK(budget.deltaSEK)} over`;
}

/** Says in words whether a total fits the budget. Colour only reinforces the text. */
export function BudgetChip({ budget, className = '' }: { budget: BudgetVerdict; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLES[budget.status]} ${className}`}>
      {budgetLabel(budget)}
    </span>
  );
}
