'use client';

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ProfilePanel, type ProfilePanelProps } from './ProfilePanel';

type ProfileSheetProps = ProfilePanelProps & {
  /** Trigger button text. Defaults to "Profile". */
  triggerLabel?: string;
  /** Trigger button classes, replacing the default (e.g. to drop `lg:hidden`). */
  triggerClassName?: string;
};

const DEFAULT_TRIGGER =
  'inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm hover:bg-secondary lg:hidden';

/** The profile panel as a side sheet, opened from the top bar or profile bar. */
export function ProfileSheet({ triggerLabel = 'Profile', triggerClassName = DEFAULT_TRIGGER, ...props }: ProfileSheetProps) {
  return (
    <Sheet>
      <SheetTrigger render={<button type="button" className={triggerClassName} />}>{triggerLabel}</SheetTrigger>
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
