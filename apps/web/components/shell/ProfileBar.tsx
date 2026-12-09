import { formatSEK } from '@stilindex/core';
import { listProfiles } from '@stilindex/db';
import { ProfileSheet } from '@/components/profile/ProfileSheet';
import { loadContext } from '@/lib/server/request';

const titleCase = (tag: string) => tag.charAt(0).toUpperCase() + tag.slice(1);

/** The two leading tags of a list joined by a separator, title-cased; empty if none. */
function pair(tags: string[], separator: string): string {
  return tags.slice(0, 2).map(titleCase).join(separator);
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-secondary/60 px-2.5 py-1 text-xs text-muted-foreground">{children}</span>;
}

/**
 * The profile sub-bar under the top nav: who the looks are built for, as
 * glanceable chips, with the edit control. Hidden on the narrowest screens.
 */
export async function ProfileBar() {
  const { db, profile } = await loadContext();
  const budget = `${formatSEK(profile.budgetMinSEK).replace(/\s*kr$/, '')}–${formatSEK(profile.budgetMaxSEK)}`;
  const fit = pair([...profile.trouserCuts.slice(0, 1), ...profile.topFits.slice(0, 1)], ' & ');
  const palette = pair(profile.palette, ' / ');

  return (
    <div className="border-b bg-background">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 text-sm sm:px-6">
        <span className="text-muted-foreground">
          Profile: <span className="font-medium text-foreground">{profile.name}</span>
        </span>
        <span className="price text-primary">{budget}</span>
        {fit && <Chip>{fit}</Chip>}
        {palette && <Chip>{palette}</Chip>}
        <div className="ml-auto">
          <ProfileSheet
            profiles={listProfiles(db)}
            activeId={profile.id}
            triggerLabel="Edit style profile"
            triggerClassName="inline-flex min-h-9 items-center gap-2 rounded-md border border-input px-3 text-sm hover:bg-secondary"
          />
        </div>
      </div>
    </div>
  );
}
