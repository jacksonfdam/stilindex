import { loadContext } from '@/lib/server/request';
import { BuilderTray } from './BuilderTray';
import { OwnedPanel } from './OwnedPanel';

/** The builder tray with the active profile's budget and the user's owned items. */
export async function BuilderTraySlot() {
  const { profile, owned } = await loadContext();
  return (
    <BuilderTray budget={{ minSEK: profile.budgetMinSEK, maxSEK: profile.budgetMaxSEK }}>
      <OwnedPanel items={owned} />
    </BuilderTray>
  );
}
