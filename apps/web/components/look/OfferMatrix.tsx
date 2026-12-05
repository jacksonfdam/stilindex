import { useId, type ReactNode } from 'react';
import { CATEGORIES, STORE_IDS, STORES, type LookPiece, type OutfitLook, type ProductItem, type StoreId } from '@stilindex/core';
import { ProductImage } from '@/components/product/ProductImage';
import { Price } from '@/components/product/Price';
import { SampleTag } from '@/components/product/SampleTag';
import { StoreBadge } from '@/components/product/StoreBadge';
import { CATEGORY_LABEL } from '@/lib/labels';
import { ownedImageUrl } from './PieceTile';

/** How sure we are that a product can be bought right now. */
function stockWord(item: ProductItem): string {
  if (item.source === 'sample') return 'sample';
  if (!item.inStock) return 'sold out';
  // A listing page says the product exists; only its own page confirms sizes and stock.
  return item.detailFetchedAt === null ? 'listed' : 'in stock';
}

interface Cell {
  product: ProductItem;
  kind: 'own' | 'same' | 'similar';
}

function cellsFor(piece: Extract<LookPiece, { kind: 'product' }>, look: OutfitLook): Partial<Record<StoreId, Cell>> {
  const cells: Partial<Record<StoreId, Cell>> = { [piece.item.storeId]: { product: piece.item, kind: 'own' } };
  for (const offer of look.alternatives[piece.item.id] ?? []) {
    cells[offer.storeId] ??= { product: offer.product, kind: offer.match };
  }
  return cells;
}

function StoreCell({ storeId, cell, lowest }: { storeId: StoreId; cell: Cell | undefined; lowest: boolean }) {
  const label = (
    <span className="cell-label">
      <StoreBadge storeId={storeId} />
    </span>
  );
  if (!cell) {
    return (
      <td data-empty="true">
        {label}
        <span aria-hidden="true" className="text-muted-foreground">
          —
        </span>
        <span className="sr-only">Not found at {STORES[storeId].name}</span>
      </td>
    );
  }

  const { product, kind } = cell;
  return (
    <td data-own={kind === 'own'}>
      {label}
      <div className="flex flex-col gap-1">
        <Price priceSEK={product.priceSEK} originalPriceSEK={product.originalPriceSEK} className="text-sm" />
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          <span>{stockWord(product)}</span>
          {lowest && <span className="font-semibold text-primary">▼ lowest</span>}
        </p>
        <p className="text-xs">
          {kind === 'own' && <span className="text-primary">In this look</span>}
          {kind === 'same' && <span>Same item</span>}
          {kind === 'similar' && (
            <span className="text-muted-foreground">
              Similar: <span className="text-foreground">{product.title}</span>
            </span>
          )}
        </p>
        <a
          href={product.productUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-8 items-center text-sm underline underline-offset-4 hover:text-primary pointer-coarse:min-h-11"
        >
          Go to Store <span aria-hidden="true">&nbsp;↗</span>
          <span className="sr-only">
            : {product.title} at {product.storeName} (opens in a new tab)
          </span>
        </a>
      </div>
    </td>
  );
}

interface OfferMatrixProps {
  look: OutfitLook;
  /** Extra controls for a piece, such as its Swap button. */
  renderActions?: (piece: LookPiece) => ReactNode;
}

/**
 * The price comparison for a look: one row per piece, one column per store.
 * Each cell is a price, how firm the stock information is, and a link out.
 */
export function OfferMatrix({ look, renderActions }: OfferMatrixProps) {
  const captionId = useId();
  const pieces = CATEGORIES.flatMap((category) => {
    const piece = look.pieces[category];
    return piece ? [piece] : [];
  });

  return (
    <div className="offer-matrix rounded-lg border bg-card" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table>
        <caption id={captionId} className="border-b p-3 text-start text-sm font-semibold">
          Where to buy each piece
        </caption>
        <thead>
          <tr>
            <th scope="col" className="text-sm font-semibold">
              Piece
            </th>
            {STORE_IDS.map((storeId) => (
              <th key={storeId} scope="col">
                <StoreBadge storeId={storeId} className="text-sm text-foreground" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pieces.map((piece) => {
            const cells = piece.kind === 'product' ? cellsFor(piece, look) : {};
            const prices = Object.values(cells).map((cell) => cell.product.priceSEK);
            const lowestPrice = prices.length > 1 ? Math.min(...prices) : null;

            return (
              <tr key={piece.item.id}>
                <th scope="row">
                  <div className="flex gap-3">
                    <ProductImage
                      imageUrl={piece.kind === 'owned' ? ownedImageUrl(piece.item.id) : piece.item.imageUrl}
                      alt=""
                      className="w-14 shrink-0"
                    />
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="text-[0.6875rem] uppercase tracking-wider text-muted-foreground">
                        {CATEGORY_LABEL[piece.item.category]}
                      </span>
                      <span className="text-sm font-medium">{piece.item.title}</span>
                      {piece.kind === 'product' && (
                        <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          {piece.item.brand}
                          {piece.item.source === 'sample' && <SampleTag />}
                        </span>
                      )}
                      {piece.kind === 'product' && piece.item.sizes.length > 0 && (
                        <span className="text-xs text-muted-foreground">
                          Sizes in stock: <span className="price text-foreground">{piece.item.sizes.join(', ')}</span>
                        </span>
                      )}
                      {renderActions?.(piece)}
                    </div>
                  </div>
                </th>
                {piece.kind === 'owned' ? (
                  <td colSpan={STORE_IDS.length}>
                    <span className="price text-sm text-muted-foreground">You own this · 0 kr</span>
                  </td>
                ) : (
                  STORE_IDS.map((storeId) => (
                    <StoreCell
                      key={storeId}
                      storeId={storeId}
                      cell={cells[storeId]}
                      lowest={lowestPrice !== null && cells[storeId]?.product.priceSEK === lowestPrice}
                    />
                  ))
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
