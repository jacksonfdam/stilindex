import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CrawlPanel } from '@/components/crawl/CrawlPanel';
import { failStaleJobs } from '@stilindex/db';
import { crawlStatus } from '@/lib/server/crawl';
import { loadContext } from '@/lib/server/request';

export const metadata: Metadata = { title: 'Stores' };

export default function CrawlPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 id="content" tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        Stores
      </h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Checking the crawl worker…</p>}>
        <Panel />
      </Suspense>
    </div>
  );
}

async function Panel() {
  const ctx = await loadContext();
  failStaleJobs(ctx.db);
  return <CrawlPanel initial={crawlStatus(ctx)} />;
}
