import { STORE_IDS } from '@stilindex/core';
import { catalogPillState } from '@/lib/shell/catalog-pill';
import { loadContext } from '@/lib/server/request';

/** Top-bar status pill: whether the app shows bundled samples or live crawled stores. */
export async function CatalogBadge() {
  const { mode, catalog } = await loadContext();
  const liveStores = new Set(catalog.map((product) => product.storeId)).size;
  const pill = catalogPillState(mode === 'sample' ? 'sample' : 'live', liveStores, STORE_IDS.length);
  const ok = pill.tone === 'ok';

  return (
    <p
      className={`price inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
        ok ? 'border-primary/40 text-primary' : 'border-warning/60 text-warning'
      }`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${ok ? 'bg-primary' : 'bg-warning'}`} />
      {pill.text}
      {mode === 'sample' && <span className="sr-only">. These are example products, not real offers.</span>}
    </p>
  );
}
