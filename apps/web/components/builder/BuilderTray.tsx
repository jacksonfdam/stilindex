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

const button =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-input px-3 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40';

interface BuilderTrayProps {
  budget: { minSEK: number; maxSEK: number };
  /** Extra content shown when the tray is open, such as the owned-items panel. */
  children?: ReactNode;
}

/** The look being built, kept in view at the bottom of every page. */
export function BuilderTray({ budget, children }: BuilderTrayProps) {
  const { state, dispatch, ready } = useBuilder();
  const [collapsed, setCollapsed] = useTrayCollapsed();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const pieces = builderPieces(state);
  const total = builderTotal(state);
  const ids = pieces.map(({ slot }) => slot.id);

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
      className="sticky bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-8px_24px_rgb(0_0_0/0.5)]"
    >
      {/* Capped so the tray, even with every panel open, never covers the whole page. */}
      <div className="mx-auto flex max-h-[60dvh] w-full max-w-7xl flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <h2 id="builder-title" className="price text-sm font-bold tracking-[0.15em]">
            YOUR LOOK
          </h2>
          <div className="min-w-48 flex-1 sm:max-w-sm">
            {ready && <BudgetMeter totalSEK={total} minSEK={budget.minSEK} maxSEK={budget.maxSEK} />}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${button} border-primary text-primary`} onClick={complete} disabled={!ready || busy}>
              {busy ? 'Completing…' : 'Complete the look'}
            </button>
            {ids.length > 0 ? (
              <Link href={lookHref(ids)} className={button}>
                Open<span className="sr-only"> your look</span>
              </Link>
            ) : (
              <button type="button" className={button} disabled>
                Open<span className="sr-only"> your look</span>
              </button>
            )}
            <button type="button" className={button} onClick={() => dispatch({ type: 'clear' })} disabled={ids.length === 0}>
              Clear
            </button>
            <button type="button" className={button} onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-controls="builder-slots">
              {collapsed ? 'Show pieces' : 'Hide pieces'}
            </button>
          </div>
        </div>

        <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
          {message}
        </p>

        <div id="builder-slots" hidden={collapsed} className="flex flex-col gap-3">
          <ul role="list" className="relative flex gap-2 overflow-x-auto overscroll-x-contain pb-1">
            {CATEGORIES.map((category) => {
              const slot = state.slots[category];
              return (
                <li key={category} className="flex w-44 shrink-0 flex-col gap-1 rounded-md border p-2">
                  <span className="text-[0.6875rem] uppercase tracking-wider text-muted-foreground">{CATEGORY_LABEL[category]}</span>
                  {slot ? (
                    <>
                      <span className="line-clamp-2 text-sm leading-snug">{slot.label}</span>
                      <span className="price flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        {slot.storeName ? `${slot.storeName} · ${formatSEK(slot.priceSEK)}` : 'owned · 0 kr'}
                        {slot.sample && <SampleTag />}
                      </span>
                      <span className="mt-1 flex gap-1.5">
                        {slot.storeName && (
                          <button
                            type="button"
                            aria-pressed={slot.locked}
                            onClick={() => dispatch({ type: 'toggleLock', category })}
                            className="min-h-8 rounded-md border border-input px-2 text-xs hover:bg-secondary aria-pressed:border-primary aria-pressed:text-primary pointer-coarse:min-h-11"
                          >
                            {slot.locked ? 'Locked' : 'Lock'}
                            <span className="sr-only">: {slot.label}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => dispatch({ type: 'remove', category })}
                          className="min-h-8 rounded-md border border-input px-2 text-xs hover:bg-secondary pointer-coarse:min-h-11"
                        >
                          Remove<span className="sr-only">: {slot.label}</span>
                        </button>
                      </span>
                    </>
                  ) : (
                    <span className="text-sm text-muted-foreground">Empty</span>
                  )}
                </li>
              );
            })}
          </ul>
          {children}
        </div>
      </div>
    </section>
  );
}
