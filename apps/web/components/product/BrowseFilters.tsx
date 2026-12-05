import Link from 'next/link';
import { STORES, STORE_IDS } from '@stilindex/core';
import type { BrowseQuery } from '@/lib/browse';

const control = 'min-h-11 rounded-md border border-input bg-card px-3 text-base';

/**
 * Store, price and profile filters. A plain GET form: the filters live in
 * the address, so a filtered view can be reloaded or bookmarked, and it
 * works without scripts.
 */
export function BrowseFilters({ query }: { query: BrowseQuery }) {
  return (
    <form action="/browse" method="get" className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="browse-store" className="text-sm text-muted-foreground">
          Store
        </label>
        <select id="browse-store" name="store" defaultValue={query.store ?? ''} className={control}>
          <option value="">All stores</option>
          {STORE_IDS.map((id) => (
            <option key={id} value={id}>
              {STORES[id].name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="browse-max" className="text-sm text-muted-foreground">
          Max price (kr)
        </label>
        <input
          id="browse-max"
          name="max"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={query.max ?? ''}
          className={`${control} price w-32`}
        />
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="fit" value="profile" defaultChecked={query.fit === 'profile'} className="size-5 accent-primary" />
        Match my profile
      </label>
      <div className="flex gap-2">
        <button type="submit" className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
          Apply
        </button>
        <Link href="/browse" className="inline-flex min-h-11 items-center rounded-md border border-input px-4 text-sm hover:bg-secondary">
          Reset
        </Link>
      </div>
    </form>
  );
}
