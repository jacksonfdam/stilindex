'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { CATEGORIES, formatSEK, type CompleteResult } from '@stilindex/core';
import { SampleTag } from '@/components/product/SampleTag';
import { callApi } from '@/lib/api';
import { builderPieces, builderTotal, slotsFromLook } from '@/lib/builder';
import { CATEGORY_LABEL, CATEGORY_PLURAL } from '@/lib/labels';
import { lookHref } from '@/lib/pieces';
import { BudgetMeter } from './BudgetMeter';
import { useBuilder, useTrayCollapsed } from './useBuilder';

const ghost =
  'inline-flex min-h-10 items-center justify-center rounded-md border border-input px-3 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40';
const primary =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40';

interface YourLookRailProps {
  budget: { minSEK: number; maxSEK: number };
  /** Extra content shown in the expanded panel, such as the owned-items panel. */
  children?: ReactNode;
}

/**
 * "Your Look": the outfit being built. A sticky right-column panel from `lg`
 * up; below that, a collapsible drawer pinned to the bottom of the screen so
 * the builder stays reachable on phones.
 */
export function YourLookRail({ budget, children }: YourLookRailProps) {
  const { state, dispatch, ready } = useBuilder();
  const [collapsed, setCollapsed] = useTrayCollapsed();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const pieces = builderPieces(state);
  const total = builderTotal(state);
  const ids = pieces.map(({ slot }) => slot.id);
  const filled = new Set(pieces.map(({ category }) => category));

  const complete = async () => {
    setBusy(true);
    setMessage('');
    const result = await callApi<CompleteResult>('POST', '/api/looks/complete', {
      pieceIds: ids,
      lockedIds: pieces.filter(({ slot }) => slot.locked).map(({ slot }) => slot.id),
    });
    setBusy(false);
    if (!result.ok) return setMessage(result.message);
    const outcome = result.data;
    if (outcome.ok) {
      dispatch({ type: 'replace', slots: slotsFromLook(outcome.look) });
      return setMessage('Look completed.');
    }
    if (outcome.reason === 'no-candidates') {
      return setMessage(`No ${CATEGORY_PLURAL[outcome.slot]} match your profile. Loosen an exclusion, or add one yourself.`);
    }
    const anythingKept = pieces.some(({ slot }) => slot.locked);
    setMessage(
      anythingKept
        ? 'The pieces you locked leave no room in your maximum budget. Unlock or remove one.'
        : `No complete look fits under ${formatSEK(budget.maxSEK)}. Raise the maximum in your profile.`,
    );
  };

  return (
    <section
      aria-labelledby="builder-title"
      className="z-40 border bg-card max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:rounded-t-xl max-lg:border-t max-lg:pb-[env(safe-area-inset-bottom,0px)] max-lg:shadow-[0_-8px_24px_rgb(0_0_0/0.5)] lg:sticky lg:top-4 lg:rounded-xl"
    >
      <div className="flex max-h-[70dvh] flex-col gap-3 overflow-y-auto overscroll-contain p-4 lg:max-h-[calc(100dvh-2rem)]">
        <div className="flex items-center justify-between gap-3">
          <h2 id="builder-title" className="price text-sm font-bold tracking-[0.15em]">
            YOUR LOOK
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
              onClick={() => dispatch({ type: 'clear' })}
              disabled={ids.length === 0}
            >
              Clear all
            </button>
            <button
              type="button"
              className="rounded-md border border-input px-2 py-1 text-xs hover:bg-secondary lg:hidden"
              onClick={() => setCollapsed(!collapsed)}
              aria-expanded={!collapsed}
              aria-controls="builder-slots"
            >
              {collapsed ? 'Show' : 'Hide'}
            </button>
          </div>
        </div>

        {ready && (
          <div className="rounded-lg bg-secondary/40 p-3">
            <p className="price text-2xl font-semibold">{formatSEK(total)}</p>
            <div className="mt-2">
              <BudgetMeter totalSEK={total} minSEK={budget.minSEK} maxSEK={budget.maxSEK} />
            </div>
          </div>
        )}

        <div id="builder-slots" hidden={collapsed} className="flex flex-col gap-3">
          <ul role="list" className="flex flex-col gap-2">
            {CATEGORIES.map((category) => {
              const slot = state.slots[category];
              if (!slot) {
                return (
                  <li
                    key={category}
                    className="flex items-center justify-between gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground"
                  >
                    <span className="text-[0.6875rem] uppercase tracking-wider">{CATEGORY_LABEL[category]} · Empty slot</span>
                    <button type="button" className="rounded-md border border-input px-2 py-1 text-xs hover:bg-secondary" onClick={complete} disabled={busy}>
                      + Add
                    </button>
                  </li>
                );
              }
              return (
                <li key={category} className="flex items-start gap-3 rounded-lg border p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.6875rem] uppercase tracking-wider text-muted-foreground">
                      {CATEGORY_LABEL[category]}
                      {slot.storeName ? ` · ${slot.storeName}` : ''}
                    </p>
                    <p className="line-clamp-2 text-sm font-medium leading-snug">{slot.label}</p>
                    <p className="price flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      {slot.storeName ? formatSEK(slot.priceSEK) : 'owned · 0 kr'}
                      {slot.sample && <SampleTag />}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    {slot.storeName && (
                      <button
                        type="button"
                        aria-pressed={slot.locked}
                        onClick={() => dispatch({ type: 'toggleLock', category })}
                        className="min-h-8 rounded-md border border-input px-2 text-xs hover:bg-secondary aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
                      >
                        <span aria-hidden="true">{slot.locked ? '🔒' : '🔓'}</span>
                        <span className="sr-only">{slot.locked ? 'Locked' : 'Lock'}: {slot.label}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dispatch({ type: 'remove', category })}
                      className="min-h-8 rounded-md border border-input px-2 text-xs hover:bg-secondary"
                    >
                      <span aria-hidden="true">✕</span>
                      <span className="sr-only">Remove: {slot.label}</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <button type="button" className={primary} onClick={complete} disabled={!ready || busy || filled.size === CATEGORIES.length}>
            <span aria-hidden="true">✨</span>
            {busy ? 'Completing…' : 'Auto-complete empty slots'}
          </button>

          <div className="grid grid-cols-2 gap-2">
            {ids.length > 0 ? (
              <Link href={`/stores?pieces=${encodeURIComponent(ids.join(','))}`} className={ghost}>
                Compare stores
              </Link>
            ) : (
              <button type="button" className={ghost} disabled>
                Compare stores
              </button>
            )}
            {ids.length > 0 ? (
              <Link href={`/studio?pieces=${encodeURIComponent(ids.join(','))}`} className={ghost}>
                Try on look
              </Link>
            ) : (
              <button type="button" className={ghost} disabled>
                Try on look
              </button>
            )}
          </div>

          {ids.length > 0 && (
            <Link href={lookHref(ids)} className="text-center text-xs text-muted-foreground hover:text-foreground">
              Open the full look page
            </Link>
          )}

          {children}
        </div>

        <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
          {message}
        </p>
      </div>
    </section>
  );
}
