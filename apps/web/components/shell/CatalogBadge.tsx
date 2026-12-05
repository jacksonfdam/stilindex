import { STORE_IDS } from '@stilindex/core';
import { loadContext } from '@/lib/server/request';

/** Says whether the app is showing bundled samples or crawled products. */
export async function CatalogBadge() {
  const { mode, catalog } = await loadContext();
  if (mode === 'sample') {
    return (
      <p className="price rounded-md border border-warning/60 px-2 py-1 text-xs text-warning">
        Catalog: SAMPLE<span className="sr-only">. These are example products, not real offers.</span>
      </p>
    );
  }
  const stores = new Set(catalog.map((product) => product.storeId)).size;
  return (
    <p className="price rounded-md border border-primary/60 px-2 py-1 text-xs text-primary">
      Live · {stores} of {STORE_IDS.length} stores
    </p>
  );
}
