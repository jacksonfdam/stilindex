'use client';

import type { StyleProfile } from '@stilindex/core';
import { ProfileForm } from './ProfileForm';
import { ProfileSwitcher } from './ProfileSwitcher';

export interface ProfilePanelProps {
  profiles: StyleProfile[];
  activeId: string;
}

/** The profile switcher and the form for the active profile. */
export function ProfilePanel({ profiles, activeId }: ProfilePanelProps) {
  const active = profiles.find((profile) => profile.id === activeId) ?? profiles[0];
  if (!active) return <p className="text-sm text-muted-foreground">No profile found. Reload the page.</p>;
  return (
    <div className="flex flex-col gap-5">
      <ProfileSwitcher profiles={profiles} active={active} />
      <hr />
      {/* Keyed by id so switching profile resets the form instead of carrying edits over. */}
      <ProfileForm key={active.id} profile={active} />
    </div>
  );
}
