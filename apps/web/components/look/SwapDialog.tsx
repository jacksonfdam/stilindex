'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatSEK, type Category, type ProductItem } from '@stilindex/core';
import { ProductImage } from '@/components/product/ProductImage';
import { Price } from '@/components/product/Price';
import { SampleTag } from '@/components/product/SampleTag';
import { StoreBadge } from '@/components/product/StoreBadge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { callApi } from '@/lib/api';
import { CATEGORY_LABEL } from '@/lib/labels';
import { encodePieces } from '@/lib/pieces';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; candidates: ProductItem[] };

interface SwapDialogProps {
  slot: Category;
  /** Every piece id of the look, in order. */
  pieceIds: string[];
  /** The piece being replaced. */
  current: { id: string; title: string; priceSEK: number };
  /** Page a replacement navigates to, with the new pieces. Defaults to the look page. */
  basePath?: '/look' | '/stores';
}

const priceChange = (deltaSEK: number): string =>
  deltaSEK === 0 ? 'same price' : `${deltaSEK > 0 ? '+' : '−'}${formatSEK(Math.abs(deltaSEK))}`;

/** Offers replacements for one piece. Picking one opens the same look with that piece swapped and the rest untouched. */
export function SwapDialog({ slot, pieceIds, current, basePath = '/look' }: SwapDialogProps) {
  const hrefFor = (ids: string[]) => `${basePath}?pieces=${encodeURIComponent(encodePieces(ids))}`;
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = async () => {
    setState({ kind: 'loading' });
    const query = `pieces=${encodeURIComponent(encodePieces(pieceIds))}&slot=${slot}`;
    const result = await callApi<{ candidates: ProductItem[] }>('GET', `/api/swap?${query}`);
    setState(result.ok ? { kind: 'ready', candidates: result.data.candidates } : { kind: 'error', message: result.message });
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void load();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        render={<button type="button" className="mt-1 inline-flex min-h-8 w-fit items-center rounded-md border border-input px-2.5 text-sm hover:bg-secondary pointer-coarse:min-h-11" />}
      >
        Swap<span className="sr-only">: {current.title}</span>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto overscroll-contain sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Swap the {CATEGORY_LABEL[slot].toLowerCase()}</DialogTitle>
          <DialogDescription>
            Replaces {current.title}. Everything else in the look stays, and the total stays inside your maximum.
          </DialogDescription>
        </DialogHeader>

        {state.kind === 'loading' && <p role="status">Finding options…</p>}
        {state.kind === 'error' && (
          <div role="alert" className="flex flex-col items-start gap-2">
            <p className="text-destructive">
              <span aria-hidden="true">⚠ </span>
              <span className="sr-only">Error: </span>
              {state.message}
            </p>
            <button type="button" onClick={load} className="min-h-11 rounded-md border border-input px-3 text-sm hover:bg-secondary">
              Try again
            </button>
          </div>
        )}
        {state.kind === 'ready' && state.candidates.length === 0 && (
          <p role="status">Nothing else in this slot fits your profile and budget.</p>
        )}
        {state.kind === 'ready' && state.candidates.length > 0 && (
          <ul role="list" className="flex flex-col gap-2">
            {state.candidates.map((candidate) => (
              <li key={candidate.id}>
                <Link
                  href={hrefFor(pieceIds.map((id) => (id === current.id ? candidate.id : id)))}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 rounded-md border p-2 hover:border-primary hover:bg-secondary"
                >
                  <ProductImage imageUrl={candidate.imageUrl} alt="" className="w-14 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-xs font-bold uppercase tracking-wide">{candidate.brand}</span>
                    <span className="text-sm">{candidate.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2">
                      <StoreBadge storeId={candidate.storeId} />
                      {candidate.source === 'sample' && <SampleTag />}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5">
                    <Price priceSEK={candidate.priceSEK} className="text-sm" />
                    <span className="price text-xs text-muted-foreground">{priceChange(candidate.priceSEK - current.priceSEK)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
