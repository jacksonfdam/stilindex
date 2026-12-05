import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CATEGORIES } from '@stilindex/core';
import { EditInBuilderButton } from '@/components/builder/EditInBuilderButton';
import { CheckStockButton } from '@/components/look/CheckStockButton';
import { LookHeader } from '@/components/look/LookHeader';
import { TryOnLink } from '@/components/look/TryOnLink';
import { OfferMatrix } from '@/components/look/OfferMatrix';
import { SwapDialog } from '@/components/look/SwapDialog';
import { slotsFromLook } from '@/lib/builder';
import { decodePieces } from '@/lib/pieces';
import { resolveLook } from '@/lib/server/looks';
import { loadContext } from '@/lib/server/request';

export const metadata: Metadata = { title: 'Look' };

export default function LookPage({ searchParams }: PageProps<'/look'>) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the look…</p>}>
      <Look searchParams={searchParams} />
    </Suspense>
  );
}

async function Look({ searchParams }: Pick<PageProps<'/look'>, 'searchParams'>) {
  const { pieces } = await searchParams;
  const ctx = await loadContext();
  const { look, missing } = resolveLook(decodePieces(pieces), ctx);

  if (!look) {
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 id="content" tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          This look is empty
        </h1>
        <p className="text-muted-foreground">
          {missing.length > 0
            ? 'None of its pieces are listed any more. The catalog may have been refreshed since the link was made.'
            : 'The link does not name any pieces.'}
        </p>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm hover:bg-secondary">
          Back to looks
        </Link>
      </div>
    );
  }

  const pieceIds = CATEGORIES.flatMap((category) => look.pieces[category]?.item.id ?? []);

  return (
    <div className="flex flex-col gap-6">
      <LookHeader
        look={look}
        missing={missing}
        actions={
          <>
            <TryOnLink look={look} pieceIds={pieceIds} />
            <EditInBuilderButton slots={slotsFromLook(look, true)} />
            {ctx.mode === 'live' && <CheckStockButton pieceIds={pieceIds} />}
          </>
        }
      />
      <OfferMatrix
        look={look}
        renderActions={(piece) =>
          piece.kind === 'product' ? (
            <SwapDialog
              slot={piece.item.category}
              pieceIds={pieceIds}
              current={{ id: piece.item.id, title: piece.item.title, priceSEK: piece.item.priceSEK }}
            />
          ) : null
        }
      />
    </div>
  );
}
