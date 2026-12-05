import { discountPercent, formatSEK } from '@stilindex/core';

interface PriceProps {
  priceSEK: number;
  originalPriceSEK?: number | null;
  className?: string;
}

/** A price in SEK. A reduced price shows the old one struck through and the saving in percent. */
export function Price({ priceSEK, originalPriceSEK = null, className = '' }: PriceProps) {
  const discount = discountPercent(priceSEK, originalPriceSEK);
  if (discount === null || originalPriceSEK === null) {
    return <span className={`price ${className}`}>{formatSEK(priceSEK)}</span>;
  }
  return (
    <span className={`price inline-flex flex-wrap items-baseline gap-x-2 ${className}`}>
      <s className="text-muted-foreground">
        <span className="sr-only">Was </span>
        {formatSEK(originalPriceSEK)}
      </s>
      <span className="text-primary">
        <span className="sr-only">Now </span>
        {formatSEK(priceSEK)}
      </span>
      <span className="text-xs text-primary">−{discount}%</span>
    </span>
  );
}
