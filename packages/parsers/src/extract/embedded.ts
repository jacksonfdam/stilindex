import { load } from 'cheerio';
import { EMPTY_RAW_PRODUCT, type RawProduct } from '../types';

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

/** The JSON inside `<script id="…">`, or null when it is missing or does not parse. */
export function readScriptJson(html: string, scriptId: string): unknown | null {
  const content = load(html)(`script[id="${scriptId}"]`).first().text();
  if (content.trim() === '') return null;
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * The object assigned to `window.<variable> = {…}` in an inline script.
 * Found by matching braces while skipping over strings, so braces inside
 * product names do not end the object early. Null when absent or not JSON.
 */
export function readAssignedJson(html: string, variable: string): unknown | null {
  const assignment = new RegExp(`window\\.${variable}\\s*=\\s*\\{`).exec(html);
  if (!assignment) return null;
  const start = assignment.index + assignment[0].length - 1;

  let depth = 0;
  let inString = false;
  for (let index = start; index < html.length; index += 1) {
    const char = html[index];
    if (inString) {
      if (char === '\\') index += 1;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, index + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** Every JSON document embedded in a page as a script (`application/json` or Next.js data). */
export function readAllJsonScripts(html: string): unknown[] {
  const $ = load(html);
  const values: unknown[] = [];
  $('script[type="application/json"], script#__NEXT_DATA__').each((_, element) => {
    try {
      values.push(JSON.parse($(element).text()));
    } catch {
      // Not JSON after all; skip it.
    }
  });
  return values;
}

const NAME_KEYS = ['name', 'title', 'displayName', 'productName'];
const LINK_KEY = /url|href|link/i;
const PRICE_KEY = /price/i;
const IMAGE_KEY = /image|img|thumbnail/i;
const SKU_KEYS = ['sku', 'articleCode', 'code', 'productId', 'id'];
const BRAND_KEYS = ['brand', 'brandName'];
const AMOUNT_KEYS = ['current', 'inclVat', 'value', 'amount', 'price', 'selling', 'sellingPrice'];

/** Arrays shorter than this are navigation, breadcrumbs and the like, not a product list. */
const SMALLEST_PRODUCT_LIST = 4;

const nameOf = (node: Node): string | null => NAME_KEYS.map((key) => text(node[key])).find((value) => value !== null) ?? null;

function linkOf(node: Node): string | null {
  for (const [key, value] of Object.entries(node)) {
    if (LINK_KEY.test(key) && !IMAGE_KEY.test(key) && typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}

/** Digs a number, or failing that a price text, out of whatever shape a store keeps its price in. */
function amountIn(value: unknown, depth = 0): { amount: number | null; shown: string | null } {
  if (typeof value === 'number' && Number.isFinite(value)) return { amount: value, shown: null };
  if (typeof value === 'string' && value.trim() !== '') {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? { amount: numeric, shown: null } : { amount: null, shown: value.trim() };
  }
  if (depth > 3) return { amount: null, shown: null };
  if (Array.isArray(value)) return value.length > 0 ? amountIn(value[0], depth + 1) : { amount: null, shown: null };
  if (isNode(value)) {
    for (const key of AMOUNT_KEYS) {
      if (key in value) {
        const found = amountIn(value[key], depth + 1);
        if (found.amount !== null || found.shown !== null) return found;
      }
    }
  }
  return { amount: null, shown: null };
}

function priceOf(node: Node): { amount: number | null; shown: string | null } {
  for (const [key, value] of Object.entries(node)) {
    if (!PRICE_KEY.test(key)) continue;
    const found = amountIn(value);
    if (found.amount !== null || found.shown !== null) return found;
  }
  return { amount: null, shown: null };
}

function imageOf(node: Node): string | null {
  for (const [key, value] of Object.entries(node)) {
    if (!IMAGE_KEY.test(key)) continue;
    const first = Array.isArray(value) ? value[0] : value;
    const found = isNode(first) ? (text(first.url) ?? text(first.src)) : text(first);
    if (found) return found;
  }
  return null;
}

function brandOf(node: Node): string | null {
  for (const key of BRAND_KEYS) {
    const value = node[key];
    const found = isNode(value) ? text(value.name) : Array.isArray(value) ? text(value[0]) : text(value);
    if (found) return found;
  }
  return null;
}

function skuOf(node: Node): string | null {
  for (const key of SKU_KEYS) {
    const value = node[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return null;
}

function looksLikeProduct(value: unknown): value is Node {
  if (!isNode(value)) return false;
  const price = priceOf(value);
  return nameOf(value) !== null && linkOf(value) !== null && (price.amount !== null || price.shown !== null);
}

/**
 * Finds the product list inside any JSON a store embeds in its page: the
 * largest array whose entries each carry a name, a price and a link. Used
 * for stores whose pages have not been inspected; a guess, and labelled as one.
 */
export function productsFromEmbeddedJson(value: unknown): RawProduct[] {
  let best: Node[] = [];
  const visit = (current: unknown, depth: number): void => {
    if (depth > 12) return;
    if (Array.isArray(current)) {
      if (current.length >= SMALLEST_PRODUCT_LIST && current.length > best.length && current.every(looksLikeProduct)) {
        best = current;
      }
      for (const entry of current) visit(entry, depth + 1);
    } else if (isNode(current)) {
      for (const entry of Object.values(current)) visit(entry, depth + 1);
    }
  };
  visit(value, 0);

  return best.map((node) => {
    const price = priceOf(node);
    return {
      ...EMPTY_RAW_PRODUCT,
      title: nameOf(node) ?? '',
      url: linkOf(node) ?? '',
      brand: brandOf(node),
      sku: skuOf(node),
      priceSEK: price.amount,
      priceText: price.shown,
      imageUrl: imageOf(node),
    };
  });
}
