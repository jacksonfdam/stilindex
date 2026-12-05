'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import type { StyleProfile } from '@stilindex/core';
import { callApi } from '@/lib/api';

const button = 'min-h-11 rounded-md border border-input px-3 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40';

/** Chooses which profile looks are built for, and adds or removes profiles. */
export function ProfileSwitcher({ profiles, active }: { profiles: StyleProfile[]; active: StyleProfile }) {
  const id = useId();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  const run = async (work: () => Promise<{ ok: boolean; message?: string }>) => {
    setBusy(true);
    setFailure('');
    const result = await work();
    setBusy(false);
    setConfirming(false);
    if (!result.ok) setFailure(result.message ?? 'Something went wrong.');
    else router.refresh();
  };

  const activate = (profileId: string) =>
    run(() => callApi('POST', `/api/profiles/${encodeURIComponent(profileId)}/activate`));

  const create = () =>
    run(async () => {
      // The server keeps only the profile fields, so the copied id is dropped there.
      const created = await callApi<StyleProfile>('POST', '/api/profiles', { ...active, name: `${active.name} copy`.slice(0, 60) });
      if (!created.ok) return created;
      return callApi('POST', `/api/profiles/${encodeURIComponent(created.data.id)}/activate`);
    });

  const remove = () => run(() => callApi('DELETE', `/api/profiles/${encodeURIComponent(active.id)}`));

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        Active profile
      </label>
      <select
        id={id}
        value={active.id}
        disabled={busy}
        onChange={(event) => activate(event.target.value)}
        className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-base"
      >
        {profiles.map((profile) => (
          <option key={profile.id} value={profile.id}>
            {profile.name}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={create} disabled={busy}>
          Duplicate
        </button>
        {confirming ? (
          <>
            <button type="button" className={`${button} border-destructive text-destructive`} onClick={remove} disabled={busy}>
              Confirm delete
            </button>
            <button type="button" className={button} onClick={() => setConfirming(false)} disabled={busy}>
              Keep
            </button>
          </>
        ) : (
          <button type="button" className={button} onClick={() => setConfirming(true)} disabled={busy || profiles.length <= 1}>
            Delete
          </button>
        )}
      </div>
      {profiles.length <= 1 && <p className="text-xs text-muted-foreground">Your only profile cannot be deleted.</p>}
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          <span className="sr-only">Error: </span>
          {failure}
        </p>
      )}
    </div>
  );
}
