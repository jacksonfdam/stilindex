import { Suspense } from 'react';
import { formatSEK, slotCounts, suggestLooks } from '@stilindex/core';
import { EmptyFeed } from '@/components/look/EmptyFeed';
import { LookCard } from '@/components/look/LookCard';
import { Reveal } from '@/components/motion/Reveal';
import { loadContext } from '@/lib/server/request';

const LOOKS_SHOWN = 8;

export default function FeedPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 id="content" tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        Looks
      </h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Putting looks together…</p>}>
        <Feed />
      </Suspense>
    </div>
  );
}

async function Feed() {
  const { candidates, profile } = await loadContext();
  const looks = suggestLooks({ candidates, profile, limit: LOOKS_SHOWN });

  return (
    <>
      <p className="-mt-3 text-sm text-muted-foreground">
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
    </>
  );
}
