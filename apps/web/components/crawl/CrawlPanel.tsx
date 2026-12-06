'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PAGES_PER_LISTING, type CrawlDepth, type CrawlJob, type StoreId } from '@stilindex/core';
import { callApi } from '@/lib/api';
import { jobOutcome } from '@/lib/crawl-outcome';
import type { CrawlStatus, StoreCrawlStatus } from '@/lib/server/crawl';

const ACTIVE_POLL_MS = 2_000;
const IDLE_POLL_MS = 15_000;

const DEPTHS: { value: CrawlDepth; label: string }[] = [
  { value: 'shallow', label: `Shallow: ${PAGES_PER_LISTING.shallow} page per category` },
  { value: 'normal', label: `Normal: ${PAGES_PER_LISTING.normal} pages per category` },
  { value: 'deep', label: `Deep: ${PAGES_PER_LISTING.deep} pages per category` },
];

const button =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-input px-3 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40';

const isActive = (job: CrawlJob | null): boolean => job?.status === 'queued' || job?.status === 'running';

const when = (iso: string): string => new Date(iso).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });

/** A job's state in words, with an icon that has a text alternative. Never colour alone. */
function JobLine({ job }: { job: CrawlJob }) {
  const counts = `${job.pagesDone} ${job.pagesDone === 1 ? 'page' : 'pages'}, ${job.itemsFound} ${job.itemsFound === 1 ? 'product' : 'products'}`;
  if (job.status === 'queued') return <p className="text-sm text-muted-foreground">Queued. Waiting for the crawl worker.</p>;
  if (job.status === 'running') return <p className="text-sm text-primary">Crawling… {counts} so far.</p>;
  const outcome = jobOutcome(job);
  if (outcome.tone === 'ok') {
    return (
      <p className="text-sm">
        <span aria-hidden="true" className="text-primary">✓ </span>
        {outcome.label} {job.message}
      </p>
    );
  }
  return (
    <p className="text-sm text-warning">
      <span aria-hidden="true">⚠ </span>
      <span className="font-semibold">{outcome.label}</span> {job.message}
    </p>
  );
}

function StoreRow({
  store,
  depth,
  onDepth,
  onCrawl,
  busy,
}: {
  store: StoreCrawlStatus;
  depth: CrawlDepth;
  onDepth: (depth: CrawlDepth) => void;
  onCrawl: () => void;
  busy: boolean;
}) {
  const active = isActive(store.job);
  const selectId = `depth-${store.storeId}`;
  return (
    <li className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-semibold tracking-tight">
          {store.name}
          <span
            className={`rounded-full border px-2 py-0.5 text-xs font-normal ${store.inspection === 'inspected' ? 'border-primary/60 text-primary' : 'border-warning/60 text-warning'}`}
          >
            {store.inspection === 'inspected' ? 'Parser checked against the store' : 'Not inspected yet: best effort'}
          </span>
        </h2>
        <p className="text-sm text-muted-foreground">
          Backend: <span className="price text-foreground">{store.runner ?? 'none available'}</span>
          <span className="sr-only">. </span>
          <span className="ml-2">Preferred: {store.preferredRunners.join(', ')}</span>
        </p>
        {store.job ? <JobLine job={store.job} /> : <p className="text-sm text-muted-foreground">Never crawled.</p>}
        {store.crawledCount > 0 && store.lastCrawledAt && (
          <p className="price text-xs text-muted-foreground">
            {store.crawledCount} products in the catalog, read {when(store.lastCrawledAt)}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={selectId} className="text-xs text-muted-foreground">
            Depth
          </label>
          <select
            id={selectId}
            value={depth}
            disabled={active}
            onChange={(event) => onDepth(event.target.value as CrawlDepth)}
            className="min-h-11 rounded-md border border-input bg-background px-2 text-sm"
          >
            {DEPTHS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className={`${button} border-primary text-primary`} onClick={onCrawl} disabled={active || busy}>
          {active ? (store.job?.status === 'queued' ? 'Queued' : 'Crawling…') : 'Crawl'}
          <span className="sr-only"> {store.name}</span>
        </button>
      </div>
    </li>
  );
}

/** The Stores page: what the worker can do, and a crawl control per store. Keeps itself up to date by polling. */
export function CrawlPanel({ initial }: { initial: CrawlStatus }) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [depths, setDepths] = useState<Partial<Record<StoreId, CrawlDepth>>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [confirmingReset, setConfirmingReset] = useState(false);
  const previous = useRef(initial);

  const apply = (next: CrawlStatus): void => {
    // Say out loud what just finished, and refresh the rest of the page when the catalog changed.
    const finished = next.stores.filter((store) => {
      const before = previous.current.stores.find((entry) => entry.storeId === store.storeId)?.job;
      return isActive(before ?? null) && store.job !== null && !isActive(store.job);
    });
    if (finished.length > 0) {
      setAnnouncement(finished.map((store) => `${store.name}: ${store.job!.status}. ${store.job!.message}`).join(' '));
      router.refresh();
    }
    previous.current = next;
    setStatus(next);
  };

  const refresh = async (): Promise<void> => {
    const result = await callApi<CrawlStatus>('GET', '/api/crawl');
    if (result.ok) apply(result.data);
  };

  const active = status.active;
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, active ? ACTIVE_POLL_MS : IDLE_POLL_MS);
    return () => clearInterval(timer);
    // `refresh` reads only refs and setters, so the interval is rebuilt only when the pace changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const crawl = async (storeId: StoreId): Promise<void> => {
    setBusy(true);
    setFailure('');
    const result = await callApi('POST', '/api/crawl', { storeId, depth: depths[storeId] ?? 'shallow' });
    setBusy(false);
    if (!result.ok) return setFailure(result.message);
    await refresh();
  };

  const reset = async (): Promise<void> => {
    setBusy(true);
    setFailure('');
    const result = await callApi('POST', '/api/crawl/reset', {});
    setBusy(false);
    setConfirmingReset(false);
    if (!result.ok) return setFailure(result.message);
    setAnnouncement('Crawled products deleted. The sample catalog is back.');
    await refresh();
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="worker-title" className="flex flex-col gap-2 rounded-lg border bg-card p-4">
        <h2 id="worker-title" className="text-lg font-semibold tracking-tight">
          Crawl worker
        </h2>
        {status.worker.online ? (
          <p className="text-sm">
            <span aria-hidden="true" className="text-primary">● </span>
            Running.
          </p>
        ) : (
          <p className="text-sm text-warning">
            <span aria-hidden="true">⚠ </span>
            The crawl worker is not running. Start it with <code className="price">pnpm worker</code>. Requests wait in the queue until it starts.
          </p>
        )}
        {status.worker.runners.length > 0 && (
          <ul role="list" className="flex flex-col gap-1 text-sm">
            {status.worker.runners.map((runner) => (
              <li key={runner.id}>
                <span className="price">{runner.id}</span>
                {runner.version && <span className="price text-muted-foreground"> {runner.version}</span>}:{' '}
                {runner.available ? <span className="text-primary">available</span> : <span className="text-muted-foreground">unavailable. {runner.reason}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm text-muted-foreground">
        A crawl reads a store’s public category pages one at a time, follows its robots.txt and stops if the store refuses. Nothing is
        disguised. You are responsible for respecting each store’s terms.
      </p>

      <ul role="list" className="flex flex-col gap-3">
        {status.stores.map((store) => (
          <StoreRow
            key={store.storeId}
            store={store}
            depth={depths[store.storeId] ?? 'shallow'}
            onDepth={(depth) => setDepths((current) => ({ ...current, [store.storeId]: depth }))}
            onCrawl={() => void crawl(store.storeId)}
            busy={busy}
          />
        ))}
      </ul>

      <section aria-labelledby="reset-title" className="flex flex-col items-start gap-2 rounded-lg border p-4">
        <h2 id="reset-title" className="text-lg font-semibold tracking-tight">
          Catalog
        </h2>
        <p className="text-sm text-muted-foreground">
          {status.mode === 'live'
            ? 'Showing crawled products. The bundled samples are hidden.'
            : 'Showing the bundled samples. They disappear as soon as a crawl brings in real products.'}
        </p>
        {status.mode === 'live' &&
          (confirmingReset ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${button} border-destructive text-destructive`} onClick={() => void reset()} disabled={busy}>
                Delete crawled products
              </button>
              <button type="button" className={button} onClick={() => setConfirmingReset(false)} disabled={busy}>
                Keep
              </button>
            </div>
          ) : (
            <button type="button" className={button} onClick={() => setConfirmingReset(true)} disabled={busy || status.running}>
              Reset to samples
            </button>
          ))}
        {status.mode === 'live' && status.running && <p className="text-xs text-muted-foreground">Available once the running crawl has finished. Crawls still waiting are cancelled by a reset.</p>}
      </section>

      {failure && (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          <span className="sr-only">Error: </span>
          {failure}
        </p>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
