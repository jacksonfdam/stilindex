import type { ReactNode } from 'react';
import type { ProductItem } from '@stilindex/core';
import { capitalise } from '@/lib/labels';
import { Price } from './Price';
import { ProductImage } from './ProductImage';
import { SampleTag } from './SampleTag';
import { StoreBadge } from './StoreBadge';

interface ProductCardProps {
  item: ProductItem;
  /** Extra controls under the card, such as "Add to look". */
  actions?: ReactNode;
  /** Load the picture straight away; for cards visible without scrolling. */
  eager?: boolean;
}

/** One product: picture, brand, name, colour, price and the store that sells it. */
export function ProductCard({ item, actions, eager = false }: ProductCardProps) {
  const colour = item.colorTags[0];
  return (
    <article className="flex h-full min-w-0 flex-col gap-2">
      <ProductImage imageUrl={item.imageUrl} alt="" loading={eager ? 'eager' : 'lazy'} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate text-xs font-bold uppercase tracking-wide">{item.brand}</p>
        <h3 className="line-clamp-2 text-sm leading-snug">{item.title}</h3>
        {colour && <p className="text-xs text-muted-foreground">{capitalise(colour)}</p>}
        <Price priceSEK={item.priceSEK} originalPriceSEK={item.originalPriceSEK} className="mt-1 text-sm" />
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StoreBadge storeId={item.storeId} />
          {item.source === 'sample' && <SampleTag />}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {actions}
        <a
          href={item.productUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-input px-3 text-sm hover:bg-secondary"
        >
          Go to Store <span aria-hidden="true">&nbsp;↗</span>
          <span className="sr-only">
            : {item.title} at {item.storeName} (opens in a new tab)
          </span>
        </a>
      </div>
    </article>
  );
}
