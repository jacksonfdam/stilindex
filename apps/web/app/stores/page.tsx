import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CATEGORIES, formatSEK } from '@stilindex/core';
import { BudgetChip } from '@/components/look/BudgetChip';
import { OfferMatrix } from '@/components/look/OfferMatrix';
import { SwapDialog } from '@/components/look/SwapDialog';
import { cheapestSwap } from '@/lib/stores/cheapest';
import { decodePieces } from '@/lib/pieces';
import { resolveLook } from '@/lib/server/looks';
import { loadContext } from '@/lib/server/request';

export const metadata: Metadata = { title: 'Where to buy' };

export default function StoresPage({ searchParams }: PageProps<'/stores'>) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Comparing stores…</p>}>
      <Stores searchParams={searchParams} />
    </Suspense>
  );
}

async function Stores({ searchParams }: Pick<PageProps<'/stores'>, 'searchParams'>) {
  const { pieces } = await searchParams;
  const ctx = await loadContext();
  const { look } = resolveLook(decodePieces(pieces), ctx);

  if (!look) {
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 id="content" tabIndex={-1} className="display text-3xl outline-none">
          Nothing to compare
        </h1>
        <p className="text-muted-foreground">Pick a look first, then come back to see where to buy each piece.</p>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm hover:bg-secondary">
          Back to Looks
        </Link>
      </div>
    );
  }

  const pieceIds = CATEGORIES.flatMap((category) => look.pieces[category]?.item.id ?? []);
  const cheapest = cheapestSwap(look);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link href="/" className="w-fit text-sm text-muted-foreground hover:text-foreground">
          ← Back to Looks
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 id="content" tabIndex={-1} className="display text-3xl outline-none">
                Where to buy: {look.title}
              </h1>
              <BudgetChip budget={look.budget} />
            </div>
            <p className="text-sm text-muted-foreground">
              Compare exact pieces and lower-priced alternatives across Swedish retailers. Swap any piece to change the total.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <p className="price text-xl font-semibold">
              <span className="sr-only">Total </span>
              {formatSEK(look.totalSEK)}
            </p>
            {cheapest.savingSEK > 0 && (
              <Link
                href={`/stores?pieces=${encodeURIComponent(cheapest.pieceIds.join(','))}`}
                className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Swap all to cheapest ({formatSEK(cheapest.totalSEK)})
              </Link>
            )}
          </div>
        </div>
      </div>

      <OfferMatrix
        look={look}
        renderActions={(piece) =>
          piece.kind === 'product' ? (
            <SwapDialog
              slot={piece.item.category}
              pieceIds={pieceIds}
              current={{ id: piece.item.id, title: piece.item.title, priceSEK: piece.item.priceSEK }}
              basePath="/stores"
            />
          ) : null
        }
      />
    </div>
  );
}
