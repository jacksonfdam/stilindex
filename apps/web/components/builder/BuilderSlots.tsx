import { loadContext } from '@/lib/server/request';
import { BuilderTray } from './BuilderTray';

/** The builder tray with the active profile's budget. */
export async function BuilderTraySlot() {
  const { profile } = await loadContext();
  return <BuilderTray budget={{ minSEK: profile.budgetMinSEK, maxSEK: profile.budgetMaxSEK }} />;
}
