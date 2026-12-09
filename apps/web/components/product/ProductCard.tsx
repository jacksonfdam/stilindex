import type { ReactNode } from 'react';
import type { ProductItem } from '@stilindex/core';
import { capitalise } from '@/lib/labels';
import { Price } from './Price';
import { ProductImage } from './ProductImage';
import { SampleTag } from './SampleTag';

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
    <article className="flex h-full min-w-0 flex-col gap-3 rounded-xl border bg-card p-3">
      <ProductImage imageUrl={item.imageUrl} alt="" loading={eager ? 'eager' : 'lazy'} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground">
          {item.brand}
          {colour ? ` · ${capitalise(colour)}` : ''}
        </p>
        <h3 className="line-clamp-2 text-sm font-medium leading-snug">{item.title}</h3>
        <div className="mt-1 flex items-center justify-between gap-2">
          <Price priceSEK={item.priceSEK} originalPriceSEK={item.originalPriceSEK} className="text-sm" />
          <span className="flex items-center gap-x-2 truncate text-xs text-muted-foreground">
            {item.storeName}
            {item.source === 'sample' && <SampleTag />}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="[&>button]:w-full">{actions}</div>
        <a
          href={item.productUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-8 items-center justify-center text-xs text-muted-foreground hover:text-foreground"
        >
          Go to store <span aria-hidden="true">&nbsp;↗</span>
          <span className="sr-only">
            : {item.title} at {item.storeName} (opens in a new tab)
          </span>
        </a>
      </div>
    </article>
  );
}
