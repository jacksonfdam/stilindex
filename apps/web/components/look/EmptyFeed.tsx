import { REQUIRED_SLOTS, formatSEK, type Category, type StyleProfile } from '@stilindex/core';
import { CATEGORY_PLURAL, capitalise } from '@/lib/labels';

/** Explains why no look could be suggested, and what to change. Never a blank page. */
export function EmptyFeed({ counts, profile }: { counts: Record<Category, number>; profile: StyleProfile }) {
  const emptySlot = REQUIRED_SLOTS.find((slot) => counts[slot] === 0);

  return (
    <div role="status" className="rounded-lg border border-dashed bg-card p-6">
      <h2 className="text-lg font-semibold">No looks to show</h2>
      {emptySlot ? (
        <>
          <p className="mt-2">No {CATEGORY_PLURAL[emptySlot]} match your profile.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            A look needs a top, a bottom and shoes. Loosen an exclusion or change the department in your profile.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2">
            Nothing fits your budget of{' '}
            <span className="price">
              {formatSEK(profile.budgetMinSEK)}–{formatSEK(profile.budgetMaxSEK)}
            </span>
            .
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Widen the budget range in your profile.</p>
        </>
      )}
      <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
        {REQUIRED_SLOTS.map((slot) => (
          <div key={slot} className="flex gap-1.5">
            <dt>{capitalise(CATEGORY_PLURAL[slot])} matching:</dt>
            <dd className="price">{counts[slot]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
