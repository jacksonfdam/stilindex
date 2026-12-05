import { useId } from 'react';
import { budgetVerdict, formatSEK } from '@stilindex/core';
import { budgetLabel } from '@/components/look/BudgetChip';

interface BudgetMeterProps {
  totalSEK: number;
  minSEK: number;
  maxSEK: number;
}

const TEXT: Record<'under' | 'within' | 'over', string> = {
  under: 'text-muted-foreground',
  within: 'text-primary',
  over: 'text-warning',
};

/** Shows a running total against the budget range, as a gauge and in words. */
export function BudgetMeter({ totalSEK, minSEK, maxSEK }: BudgetMeterProps) {
  const id = useId();
  const verdict = budgetVerdict(totalSEK, minSEK, maxSEK);
  // The scale runs a quarter past the maximum so an over-budget total still has room to show.
  const scaleMax = Math.max(maxSEK * 1.25, totalSEK, 1);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p id={id} className="price text-sm">
        <span className="font-semibold">{formatSEK(totalSEK)}</span>
        <span className="text-muted-foreground">
          {' '}
          of {formatSEK(minSEK)}–{formatSEK(maxSEK)}
        </span>
      </p>
      <meter
        aria-labelledby={id}
        min={0}
        max={scaleMax}
        low={minSEK}
        high={maxSEK}
        optimum={(minSEK + maxSEK) / 2}
        value={Math.min(totalSEK, scaleMax)}
        className="h-2 w-full min-w-32"
      />
      <p role="status" className={`text-xs font-medium ${TEXT[verdict.status]}`}>
        {budgetLabel(verdict)}
      </p>
    </div>
  );
}
