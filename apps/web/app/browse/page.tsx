import type { Metadata } from 'next';
import { Suspense } from 'react';
import { STORE_IDS } from '@stilindex/core';
import { AddToLookButton } from '@/components/builder/AddToLookButton';
import { YourLookRailSlot } from '@/components/builder/BuilderSlots';
import { BrowseFilters } from '@/components/product/BrowseFilters';
import { ProductCard } from '@/components/product/ProductCard';
import { browseRows, parseBrowseQuery } from '@/lib/browse';
import { CATEGORY_PLURAL, capitalise } from '@/lib/labels';
import { loadContext } from '@/lib/server/request';

export const metadata: Metadata = { title: 'Browse' };

/** Cards visible in the first row on a wide screen; their pictures load without waiting for a scroll. */
const EAGER_CARDS = 6;

export default function BrowsePage({ searchParams }: PageProps<'/browse'>) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-5 max-lg:pb-40">
        <h1 id="content" tabIndex={-1} className="display text-3xl outline-none">
          Browse Pieces
        </h1>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading products…</p>}>
          <Browse searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense fallback={<div className="hidden lg:block" />}>
        <YourLookRailSlot />
      </Suspense>
    </div>
  );
}

async function Browse({ searchParams }: Pick<PageProps<'/browse'>, 'searchParams'>) {
  const query = parseBrowseQuery(await searchParams);
  const { catalog, profile } = await loadContext();
  const rows = browseRows(catalog, profile, query);
  const total = rows.reduce((sum, row) => sum + row.items.length, 0);

  const pill = 'inline-flex min-h-9 items-center rounded-full border border-input px-3 text-sm hover:bg-secondary';

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm text-muted-foreground">
          Mix individual garments from {STORE_IDS.length} Swedish stores directly into Your Look.
        </p>
        <p className="price text-sm text-muted-foreground">{total} pieces indexed</p>
      </div>

      <BrowseFilters query={query} />

      {rows.length === 0 ? (
        <p role="status" className="rounded-lg border border-dashed bg-card p-6">
          No products match these filters. Raise the price ceiling or pick another store.
        </p>
      ) : (
        <>
          <nav aria-label="Jump to a category" className="flex flex-wrap gap-2">
            <a href="#content" className={pill}>
              All <span className="price text-muted-foreground">({total})</span>
            </a>
            {rows.map((row) => (
              <a key={row.category} href={`#cat-${row.category}`} className={pill}>
                {capitalise(CATEGORY_PLURAL[row.category])} <span className="price text-muted-foreground">({row.items.length})</span>
              </a>
            ))}
          </nav>

          {rows.map((row, rowIndex) => (
            <section key={row.category} id={`cat-${row.category}`} className="flex scroll-mt-4 flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold tracking-tight">{capitalise(CATEGORY_PLURAL[row.category])}</h2>
                <span className="price text-sm text-muted-foreground">{row.items.length} items</span>
              </div>
              <ul role="list" className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                {row.items.map((item, index) => (
                  <li key={item.id}>
                    <ProductCard
                      item={item}
                      eager={rowIndex === 0 && index < EAGER_CARDS}
                      actions={
                        <AddToLookButton
                          category={item.category}
                          piece={{
                            id: item.id,
                            priceSEK: item.priceSEK,
                            label: item.title,
                            storeName: item.storeName,
                            sample: item.source === 'sample',
                          }}
                        />
                      }
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}
