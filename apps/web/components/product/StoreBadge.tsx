import { STORES, type StoreId } from '@stilindex/core';

/** A store's name as a text chip with its drawn monogram. Retailer logos are never used. */
export function StoreBadge({ storeId, className = '' }: { storeId: StoreId; className?: string }) {
  const store = STORES[storeId];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs text-muted-foreground ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 16px local SVG needs no optimisation */}
      <img src={store.monogram} alt="" width={16} height={16} className="rounded-[3px]" />
      {store.name}
    </span>
  );
}
