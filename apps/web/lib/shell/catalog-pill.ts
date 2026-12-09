/** What the top-bar status pill shows for the current catalog mode. */
export interface CatalogPill {
  tone: 'ok' | 'warning';
  text: string;
}

/**
 * The status pill wording. Everything runs on this computer, so both states
 * lead with "Local ·": live shows how many stores are reachable, sample warns
 * that the products are examples.
 */
export function catalogPillState(mode: 'live' | 'sample', liveStores: number, totalStores: number): CatalogPill {
  if (mode === 'sample') {
    return { tone: 'warning', text: 'Local · sample catalog' };
  }
  return { tone: 'ok', text: `Local · ${liveStores}/${totalStores} stores live` };
}
