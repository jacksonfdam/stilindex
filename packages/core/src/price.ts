/** A run of digits with the separators Swedish stores put inside a price. */
const AMOUNT = String.raw`\d[\d\s.,]*`;

/** `kr`, `kr.`, `SEK` or `:-`, not followed by more letters (so "kragar" is not a currency). */
const CURRENCY = String.raw`(?:kr(?![a-zåäö])\.?|sek(?![a-zåäö])|:-)`;

const AMOUNT_THEN_CURRENCY = new RegExp(`(${AMOUNT})\\s*${CURRENCY}`, 'i');
const CURRENCY_THEN_AMOUNT = new RegExp(`(?:kr(?![a-zåäö])\\.?|sek(?![a-zåäö]))\\s*(${AMOUNT})`, 'i');
const ONLY_AN_AMOUNT = new RegExp(`^\\s*(${AMOUNT})\\s*$`);
const DECIMAL_TAIL = /[.,](\d{1,2})$/;

/** Turns "1.299,00" or "1 299" into a number. Null when no digits are left. */
function toNumber(rawToken: string): number | null {
  const token = rawToken.replace(/[\s.,]+$/, '');
  const decimal = DECIMAL_TAIL.exec(token);
  const wholePart = decimal ? token.slice(0, decimal.index) : token;
  const digits = wholePart.replace(/\D/g, '');
  if (digits === '') return null;

  const value = Number(decimal ? `${digits}.${decimal[1]}` : digits);
  return Number.isFinite(value) ? value : null;
}

/**
 * Reads a price in SEK out of a piece of store text.
 *
 * Store text mixes prices with other numbers ("-20% 399 kr", "2 för 300 kr",
 * "3-pack 99 kr"), so the amount next to a currency marker is the one that
 * counts; when a text holds several, the first is returned. A text with no
 * currency marker is read only when it is nothing but a number. Returns null
 * when there is no price; never returns NaN.
 */
export function parseSEK(text: string): number | null {
  const after = AMOUNT_THEN_CURRENCY.exec(text);
  const before = CURRENCY_THEN_AMOUNT.exec(text);
  const marked = after && before ? (after.index <= before.index ? after : before) : (after ?? before);
  if (marked) return toNumber(marked[1]!);

  const alone = ONLY_AN_AMOUNT.exec(text);
  return alone ? toNumber(alone[1]!) : null;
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
