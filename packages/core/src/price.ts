const NUMBER_TOKEN = /\d[\d\s.,]*/;
const DECIMAL_TAIL = /[.,](\d{1,2})$/;

/**
 * Reads the first price in a piece of store text and returns it in SEK.
 * Handles Swedish formats such as "1 299 kr", "1.299,00 kr" and "1299:-".
 * Returns null when the text holds no number; never returns NaN.
 */
export function parseSEK(text: string): number | null {
  const token = NUMBER_TOKEN.exec(text)?.[0].replace(/[\s.,]+$/, '');
  if (!token) return null;

  const decimal = DECIMAL_TAIL.exec(token);
  const wholePart = decimal ? token.slice(0, decimal.index) : token;
  const digits = wholePart.replace(/\D/g, '');
  if (digits === '') return null;

  const value = Number(decimal ? `${digits}.${decimal[1]}` : digits);
  return Number.isFinite(value) ? value : null;
}

/** Whole-percent reduction, or null unless the original price is higher than the current one. */
export function discountPercent(priceSEK: number, originalPriceSEK: number | null): number | null {
  if (originalPriceSEK === null || originalPriceSEK <= priceSEK || originalPriceSEK <= 0) return null;
  return Math.round((1 - priceSEK / originalPriceSEK) * 100);
}

const sekFormat = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 0 });

/** Formats an amount the Swedish way, for example "1 299 kr". */
export function formatSEK(value: number): string {
  return `${sekFormat.format(value)} kr`;
}
