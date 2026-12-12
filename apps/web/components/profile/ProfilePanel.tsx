'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { StyleProfile } from '@stilindex/core';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { StyleQuiz } from '@/components/onboarding/StyleQuiz';
import { PhotoAnalysis } from '@/components/onboarding/PhotoAnalysis';
import { ProfileForm } from './ProfileForm';
import { ProfileSwitcher } from './ProfileSwitcher';

export interface ProfilePanelProps {
  profiles: StyleProfile[];
  activeId: string;
}

/** The profile switcher and the form for the active profile. */
export function ProfilePanel({ profiles, activeId }: ProfilePanelProps) {
  const router = useRouter();
  const [quizOpen, setQuizOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const active = profiles.find((profile) => profile.id === activeId) ?? profiles[0];
  if (!active) return <p className="text-sm text-muted-foreground">No profile found. Reload the page.</p>;
  return (
    <div className="flex flex-col gap-5">
      <ProfileSwitcher profiles={profiles} active={active} />
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setPhotoOpen(true)}
          className="min-h-11 rounded-md border border-input px-3 text-sm hover:bg-secondary"
        >
          New profiles from photo
        </button>
        <button
          type="button"
          onClick={() => setQuizOpen(true)}
          className="min-h-11 rounded-md border border-input px-3 text-sm hover:bg-secondary"
        >
          New profile from quiz
        </button>
      </div>
      <Sheet open={photoOpen} onOpenChange={setPhotoOpen}>
        <SheetContent side="right" className="w-[min(40rem,100dvw-1.5rem)] overflow-y-auto overscroll-contain p-4">
          <SheetHeader className="p-0">
            <SheetTitle>New profiles from photo</SheetTitle>
            <SheetDescription>Upload a photo; a local model reads hair, colours and clothes.</SheetDescription>
          </SheetHeader>
          <PhotoAnalysis
            onDone={() => {
              setPhotoOpen(false);
              router.refresh();
            }}
          />
        </SheetContent>
      </Sheet>
      <Sheet open={quizOpen} onOpenChange={setQuizOpen}>
        <SheetContent side="right" className="w-[min(32rem,100dvw-1.5rem)] overflow-y-auto overscroll-contain p-4">
          <SheetHeader className="p-0">
            <SheetTitle>New profile from quiz</SheetTitle>
            <SheetDescription>A few taps to add another style profile.</SheetDescription>
          </SheetHeader>
          <StyleQuiz
            mode="new"
            onDone={() => {
              setQuizOpen(false);
              router.refresh();
            }}
          />
        </SheetContent>
      </Sheet>
      <hr />
      {/* Keyed by id so switching profile resets the form instead of carrying edits over. */}
      <ProfileForm key={active.id} profile={active} />
    </div>
  );
}
