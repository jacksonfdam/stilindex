import { listProfiles } from '@stilindex/db';
import { loadContext } from '@/lib/server/request';
import { ProfilePanel } from './ProfilePanel';
import { ProfileSheet } from './ProfileSheet';

async function loadProfiles() {
  const { db, profile } = await loadContext();
  return { profiles: listProfiles(db), activeId: profile.id };
}

/** The profile panel as a sidebar, shown from 1024px up. */
export async function ProfileSidebar() {
  const props = await loadProfiles();
  return (
    <aside
      aria-labelledby="profile-sidebar-title"
      className="hidden w-80 shrink-0 self-start rounded-lg border bg-card p-4 lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:overscroll-contain"
    >
      <h2 id="profile-sidebar-title" className="mb-4 text-lg font-semibold tracking-tight">
        Style profile
      </h2>
      <ProfilePanel {...props} />
    </aside>
  );
}

/** The button that opens the profile panel as a sheet, shown below 1024px. */
export async function ProfileSheetSlot() {
  return <ProfileSheet {...(await loadProfiles())} />;
}
