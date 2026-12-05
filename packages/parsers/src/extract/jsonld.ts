import { load } from 'cheerio';
import { EMPTY_RAW_PRODUCT, type ProductDetailFields, type RawProduct } from '../types';

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value);
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

const hasType = (node: Node, type: string): boolean => asArray(node['@type']).includes(type);

/** Every schema.org node in a page's JSON-LD blocks, with `@graph` flattened. A block that does not parse is skipped. */
export function readJsonLd(html: string): unknown[] {
  const $ = load(html);
  const nodes: unknown[] = [];
  $('script[type="application/ld+json"]').each((_, element) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse($(element).text());
    } catch {
      return;
    }
    for (const entry of asArray(parsed)) {
      if (isNode(entry) && Array.isArray(entry['@graph'])) nodes.push(...entry['@graph']);
      else nodes.push(entry);
    }
  });
  return nodes;
}

function firstImage(value: unknown): string | null {
  const first = asArray(value)[0];
  return isNode(first) ? text(first.url) : text(first);
}

function brandName(value: unknown): string | null {
  return isNode(value) ? text(value.name) : text(value);
}

/** The first offer, if it is priced in SEK (or names no currency). */
function sekOffer(value: unknown): Node | null {
  const offer = asArray(value).find(isNode);
  if (!offer) return null;
  const currency = text(offer.priceCurrency);
  return currency === null || currency.toUpperCase() === 'SEK' ? offer : null;
}

function toRaw(node: Node): RawProduct | null {
  const title = text(node.name);
  const offer = sekOffer(node.offers);
  if (!title || !offer) return null;
  const price = Number(offer.price ?? offer.lowPrice);
  if (!Number.isFinite(price)) return null;

  return {
    ...EMPTY_RAW_PRODUCT,
    title,
    url: text(node.url) ?? text(offer.url) ?? '',
    brand: brandName(node.brand),
    priceSEK: price,
    imageUrl: firstImage(node.image),
    sku: text(node.sku),
    gtin: text(node.gtin13) ?? text(node.gtin) ?? text(node.gtin8),
  };
}

/** Products described in a page's JSON-LD: the items of an `ItemList` and any stand-alone `Product`. */
export function productsFromJsonLd(html: string): RawProduct[] {
  const products: RawProduct[] = [];
  for (const node of readJsonLd(html)) {
    if (!isNode(node)) continue;
    if (hasType(node, 'ItemList')) {
      for (const element of asArray(node.itemListElement)) {
        const item = isNode(element) && isNode(element.item) ? element.item : element;
        const raw = isNode(item) ? toRaw(item) : null;
        if (raw) products.push(raw);
      }
    } else if (hasType(node, 'Product')) {
      const raw = toRaw(node);
      if (raw) products.push(raw);
    }
  }
  return products;
}

/** Sizes, stock and product code from the `Product` node of a product page. Unknown stays null. */
export function detailFromJsonLd(html: string): ProductDetailFields {
  const product = readJsonLd(html).find((node): node is Node => isNode(node) && hasType(node, 'Product'));
  if (!product) return { gtin: null, inStock: null, sizes: null };

  const availability = asArray(product.offers)
    .filter(isNode)
    .map((offer) => text(offer.availability) ?? '');
  const inStock = availability.some((value) => /InStock|LimitedAvailability/i.test(value))
    ? true
    : availability.some((value) => /OutOfStock|SoldOut|Discontinued/i.test(value))
      ? false
      : null;

  // A size counts only when its own offer says it is in stock; a bare list of sizes says nothing about stock.
  const sizes = asArray(product.hasVariant)
    .filter(isNode)
    .filter((variant) =>
      asArray(variant.offers)
        .filter(isNode)
        .some((offer) => /InStock|LimitedAvailability/i.test(text(offer.availability) ?? '')),
    )
    .map((variant) => text(variant.size))
    .filter((size): size is string => size !== null);

  return {
    gtin: text(product.gtin13) ?? text(product.gtin) ?? text(product.gtin8),
    inStock,
    sizes: sizes.length > 0 ? [...new Set(sizes)] : null,
  };
}
