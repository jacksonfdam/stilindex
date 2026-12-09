import Link from 'next/link';
import { Suspense } from 'react';
import { KeyDrawer } from '@/components/tryon/KeyDrawer';
import { CatalogBadge } from './CatalogBadge';
import { MainNav } from './MainNav';
import { TryOnStudioButton } from './TryOnStudioButton';

export function Header() {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="price text-base font-bold tracking-[0.2em]">
          STILINDEX
        </Link>
        <MainNav />
        <div className="ml-auto flex items-center gap-3">
          <Suspense fallback={<p className="price px-2 py-1 text-xs text-muted-foreground">Local · …</p>}>
            <CatalogBadge />
          </Suspense>
          <KeyDrawer />
          <TryOnStudioButton />
        </div>
      </div>
    </header>
  );
}
