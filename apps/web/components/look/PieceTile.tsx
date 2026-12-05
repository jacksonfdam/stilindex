import type { LookPiece } from '@stilindex/core';
import { ProductImage } from '@/components/product/ProductImage';
import { Price } from '@/components/product/Price';
import { SampleTag } from '@/components/product/SampleTag';
import { StoreBadge } from '@/components/product/StoreBadge';
import { CATEGORY_LABEL } from '@/lib/labels';

/** Where an owned item's photo is served from. */
export const ownedImageUrl = (id: string): string => `/api/owned/${encodeURIComponent(id)}/image`;

/** One piece of a look: picture, slot, name, where it comes from and what it costs. */
export function PieceTile({ piece }: { piece: LookPiece }) {
  const { item } = piece;
  return (
    <li className="flex min-w-0 flex-col gap-1.5">
      <ProductImage imageUrl={piece.kind === 'owned' ? ownedImageUrl(item.id) : piece.item.imageUrl} alt="" />
      <p className="text-[0.6875rem] uppercase tracking-wider text-muted-foreground">{CATEGORY_LABEL[item.category]}</p>
      <p className="line-clamp-2 text-sm leading-snug">{item.title}</p>
      {piece.kind === 'product' ? (
        <>
          <Price priceSEK={piece.item.priceSEK} originalPriceSEK={piece.item.originalPriceSEK} className="text-sm" />
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StoreBadge storeId={piece.item.storeId} />
            {piece.item.source === 'sample' && <SampleTag />}
          </span>
        </>
      ) : (
        <p className="price text-sm text-muted-foreground">owned · 0 kr</p>
      )}
    </li>
  );
}
