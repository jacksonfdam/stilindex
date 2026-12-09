import { Suspense } from 'react';
import { formatSEK, shouldShowOnboarding, slotCounts, suggestLooks } from '@stilindex/core';
import { listProfiles } from '@stilindex/db';
import { YourLookRailSlot } from '@/components/builder/BuilderSlots';
import { EmptyFeed } from '@/components/look/EmptyFeed';
import { LookCard } from '@/components/look/LookCard';
import { Reveal } from '@/components/motion/Reveal';
import { StyleQuiz } from '@/components/onboarding/StyleQuiz';
import { loadContext } from '@/lib/server/request';
import { hasSkippedOnboarding } from '@/lib/server/onboarding';

const LOOKS_SHOWN = 8;

export default function FeedPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Putting looks together…</p>}>
      <Feed />
    </Suspense>
  );
}

async function Feed() {
  const { db, candidates, profile } = await loadContext();

  const [profileCount, skipped] = [listProfiles(db).length, await hasSkippedOnboarding()];
  if (shouldShowOnboarding({ active: profile, profileCount, skipped })) {
    return <StyleQuiz mode="onboarding" seededDefaultId={profile.id} />;
  }

  const looks = suggestLooks({ candidates, profile, limit: LOOKS_SHOWN });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-5 max-lg:pb-40">
        <h1 id="content" tabIndex={-1} className="display text-3xl outline-none">
          Curated Looks
        </h1>
        <p className="-mt-2 text-sm text-muted-foreground">
          For your profile <span className="text-foreground">{profile.name}</span>, budget{' '}
          <span className="price text-foreground">
            {formatSEK(profile.budgetMinSEK)}–{formatSEK(profile.budgetMaxSEK)}
          </span>
          .
        </p>
        {looks.length === 0 ? (
          <EmptyFeed counts={slotCounts(candidates)} profile={profile} />
        ) : (
          <ul role="list" className="flex flex-col gap-4">
            {looks.map((look, index) => (
              <li key={look.id}>
                <Reveal delay={Math.min(index, 5) * 0.04}>
                  <LookCard look={look} position={index + 1} />
                </Reveal>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Suspense fallback={<div className="hidden lg:block" />}>
        <YourLookRailSlot />
      </Suspense>
    </div>
  );
}
