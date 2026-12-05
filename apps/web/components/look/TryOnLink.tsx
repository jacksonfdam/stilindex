import Link from 'next/link';
import type { OutfitLook } from '@stilindex/core';
import { REFUSAL_TEXT, tryOnPlan } from '@/lib/tryon/eligibility';

/** A link to the studio for this look, or the reason the look cannot be tried on. */
export function TryOnLink({ look, pieceIds }: { look: OutfitLook; pieceIds: string[] }) {
  const plan = tryOnPlan(look);
  if (!plan.ok) {
    return (
      <span className="flex flex-col gap-1">
        <button type="button" disabled className="min-h-11 w-fit rounded-md border border-input px-3 text-sm opacity-50">
          Try on
        </button>
        <span className="max-w-xs text-xs text-muted-foreground">{REFUSAL_TEXT[plan.reason]}</span>
      </span>
    );
  }
  return (
    <Link
      href={`/studio?pieces=${encodeURIComponent(pieceIds.join(','))}`}
      className="inline-flex min-h-11 items-center rounded-md border border-primary px-3 text-sm font-semibold text-primary hover:bg-primary/10"
    >
      Try on
    </Link>
  );
}
