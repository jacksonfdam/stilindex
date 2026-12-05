import type { BudgetVerdict } from '../schema';

/** Says where a total sits against a budget range, and by how much it misses. */
export function budgetVerdict(totalSEK: number, minSEK: number, maxSEK: number): BudgetVerdict {
  if (totalSEK < minSEK) return { status: 'under', deltaSEK: minSEK - totalSEK };
  if (totalSEK > maxSEK) return { status: 'over', deltaSEK: totalSEK - maxSEK };
  return { status: 'within', deltaSEK: 0 };
}
