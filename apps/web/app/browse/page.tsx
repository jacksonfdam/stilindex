import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AddToLookButton } from '@/components/builder/AddToLookButton';
import { YourLookRailSlot } from '@/components/builder/BuilderSlots';
import { BrowseFilters } from '@/components/product/BrowseFilters';
import { ProductCard } from '@/components/product/ProductCard';
import { ProductRow } from '@/components/product/ProductRow';
import { browseRows, parseBrowseQuery } from '@/lib/browse';
import { CATEGORY_PLURAL, capitalise } from '@/lib/labels';
import { loadContext } from '@/lib/server/request';

export const metadata: Metadata = { title: 'Browse' };

/** Cards visible in the first row on a wide screen; their pictures load without waiting for a scroll. */
const EAGER_CARDS = 6;

export default function BrowsePage({ searchParams }: PageProps<'/browse'>) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-6 max-lg:pb-40">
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

  return (
    <>
      <BrowseFilters query={query} />
      {rows.length === 0 ? (
        <p role="status" className="rounded-lg border border-dashed bg-card p-6">
          No products match these filters. Raise the price ceiling or pick another store.
        </p>
      ) : (
        rows.map((row, rowIndex) => (
          <ProductRow key={row.category} title={capitalise(CATEGORY_PLURAL[row.category])} count={row.items.length}>
            {row.items.map((item, index) => (
              <li key={item.id} className="w-40 shrink-0 snap-start sm:w-44">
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
          </ProductRow>
        ))
      )}
    </>
  );
}
