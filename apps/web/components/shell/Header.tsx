import Link from 'next/link';
import { Suspense } from 'react';
import { ProfileSheetSlot } from '@/components/profile/ProfileSlots';
import { KeyDrawer } from '@/components/tryon/KeyDrawer';
import { CatalogBadge } from './CatalogBadge';

const NAV = [
  { href: '/', label: 'Looks' },
  { href: '/browse', label: 'Browse' },
  { href: '/crawl', label: 'Stores' },
] as const;

export function Header() {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="price text-base font-bold tracking-[0.2em]">
          STILINDEX
        </Link>
        <nav aria-label="Main" className="flex gap-1">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <Suspense fallback={<p className="price px-2 py-1 text-xs text-muted-foreground">Catalog: …</p>}>
            <CatalogBadge />
          </Suspense>
          <Suspense fallback={null}>
            <ProfileSheetSlot />
          </Suspense>
          <KeyDrawer />
        </div>
      </div>
    </header>
  );
}
