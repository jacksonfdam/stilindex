'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { CrawlJob } from '@stilindex/core';
import { callApi } from '@/lib/api';
import type { CrawlStatus } from '@/lib/server/crawl';

const POLL_MS = 2_000;

type Phase = { kind: 'idle' } | { kind: 'checking'; jobIds: string[]; count: number } | { kind: 'message'; text: string; problem: boolean };

/**
 * Asks for the sizes and stock of a look's pieces. Listing pages do not say,
 * so the worker reads each product page, only when this is pressed.
 */
export function CheckStockButton({ pieceIds }: { pieceIds: string[] }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = (): void => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stopPolling, []);

  const poll = async (jobIds: string[]): Promise<void> => {
    const result = await callApi<CrawlStatus>('GET', '/api/crawl');
    if (!result.ok) return;
    const mine = result.data.detailJobs.filter((job) => jobIds.includes(job.id));
    const pending = mine.some((job) => job.status === 'queued' || job.status === 'running');
    if (pending || mine.length < jobIds.length) {
      if (!result.data.worker.online) {
        stopPolling();
        setPhase({ kind: 'message', text: 'The crawl worker is not running. Start it with "pnpm worker"; the check stays queued.', problem: true });
      }
      return;
    }
    stopPolling();
    const trouble = mine.find((job: CrawlJob) => job.status !== 'done');
    setPhase(
      trouble
        ? { kind: 'message', text: `${trouble.status === 'blocked' ? 'Blocked by the store.' : 'Check failed.'} ${trouble.message}`, problem: true }
        : { kind: 'message', text: 'Sizes and stock updated.', problem: false },
    );
    router.refresh();
  };

  const check = async (): Promise<void> => {
    const result = await callApi<{ jobs: CrawlJob[]; skipped: number }>('POST', '/api/looks/detail', { pieceIds });
    if (!result.ok) return setPhase({ kind: 'message', text: result.message, problem: true });
    const { jobs } = result.data;
    if (jobs.length === 0) return setPhase({ kind: 'message', text: 'None of these pieces can be checked.', problem: true });

    const jobIds = jobs.map((job) => job.id);
    setPhase({ kind: 'checking', jobIds, count: jobs.reduce((sum, job) => sum + job.productIds.length, 0) });
    stopPolling();
    timer.current = setInterval(() => void poll(jobIds), POLL_MS);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => void check()}
        disabled={phase.kind === 'checking'}
        className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
      >
        {phase.kind === 'checking' ? `Checking ${phase.count} ${phase.count === 1 ? 'product' : 'products'}…` : 'Check sizes and stock'}
      </button>
      <p role="status" aria-live="polite" className={`text-sm ${phase.kind === 'message' && phase.problem ? 'text-warning' : 'text-primary'}`}>
        {phase.kind === 'message' && (
          <>
            {phase.problem && <span aria-hidden="true">⚠ </span>}
            {phase.text}
          </>
        )}
      </p>
    </div>
  );
}
