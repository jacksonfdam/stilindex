'use client';

import Link from 'next/link';
import { useRef, type KeyboardEvent } from 'react';
import { STORES, STORE_IDS } from '@stilindex/core';
import type { BrowseQuery } from '@/lib/browse';

const field = 'min-h-10 rounded-md border border-input bg-background px-3 text-sm';

/**
 * Store, price and profile filters. A GET form whose state lives in the
 * address, so a filtered view reloads and bookmarks. With scripts, changing a
 * control submits at once; without them, the hidden button and Enter still do.
 */
export function BrowseFilters({ query }: { query: BrowseQuery }) {
  const formRef = useRef<HTMLFormElement>(null);
  const submit = () => formRef.current?.requestSubmit();
  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    }
  };
  const matched = query.fit === 'profile';

  return (
    <form ref={formRef} action="/browse" method="get" className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
      <select name="store" aria-label="Store" defaultValue={query.store ?? ''} onChange={submit} className={field}>
        <option value="">All {STORE_IDS.length} stores</option>
        {STORE_IDS.map((id) => (
          <option key={id} value={id}>
            {STORES[id].name}
          </option>
        ))}
      </select>
      <input
        name="max"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label="Max price in kronor"
        placeholder="Max price (kr)"
        defaultValue={query.max ?? ''}
        onBlur={submit}
        onKeyDown={onEnter}
        className={`${field} price w-36`}
      />
      <label
        className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium ${
          matched ? 'border-primary bg-primary/15 text-primary' : 'border-input hover:bg-secondary'
        }`}
      >
        <input type="checkbox" name="fit" value="profile" defaultChecked={matched} onChange={submit} className="sr-only" />
        <span aria-hidden="true">{matched ? '✓' : '○'}</span> Match my profile
      </label>
      <button type="submit" className="sr-only">
        Apply filters
      </button>
      <Link href="/browse" className="ml-auto text-sm text-muted-foreground hover:text-foreground">
        Reset filters
      </Link>
    </form>
  );
}
