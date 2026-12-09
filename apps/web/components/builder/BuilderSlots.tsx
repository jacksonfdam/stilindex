import { loadContext } from '@/lib/server/request';
import { OwnedPanel } from './OwnedPanel';
import { YourLookRail } from './YourLookRail';

/** The "Your Look" rail with the active profile's budget and the user's owned items. */
export async function YourLookRailSlot() {
  const { profile, owned } = await loadContext();
  return (
    <YourLookRail budget={{ minSEK: profile.budgetMinSEK, maxSEK: profile.budgetMaxSEK }}>
      <OwnedPanel items={owned} />
    </YourLookRail>
  );
}
