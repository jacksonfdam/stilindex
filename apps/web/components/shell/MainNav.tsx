'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV = [
  { href: '/', label: 'Looks' },
  { href: '/browse', label: 'Browse Pieces' },
  { href: '/crawl', label: 'Stores' },
] as const;

/** Main navigation with a segmented active state, per the redesign top bar. */
export function MainNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex gap-1 rounded-full border border-border/70 bg-secondary/40 p-1">
      {NAV.map((item) => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex min-h-8 items-center rounded-full px-3 text-sm ${
              active ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
