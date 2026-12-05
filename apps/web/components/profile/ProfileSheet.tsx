'use client';

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ProfilePanel, type ProfilePanelProps } from './ProfilePanel';

/** The profile panel as a side sheet, for screens too narrow for the sidebar. */
export function ProfileSheet(props: ProfilePanelProps) {
  return (
    <Sheet>
      <SheetTrigger
        render={<button type="button" className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm hover:bg-secondary lg:hidden" />}
      >
        Profile
      </SheetTrigger>
      <SheetContent side="left" className="w-[min(22rem,100dvw-1.5rem)] overflow-y-auto overscroll-contain p-4">
        <SheetHeader className="p-0">
          <SheetTitle>Style profile</SheetTitle>
          <SheetDescription>Looks are built from this.</SheetDescription>
        </SheetHeader>
        <ProfilePanel {...props} />
      </SheetContent>
    </Sheet>
  );
}
