import { z } from 'zod';

export const CATEGORIES = ['top', 'outerwear', 'bottom', 'footwear', 'accessory'] as const;
export const CategorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof CategorySchema>;

export const STORE_IDS = ['zalando', 'boozt', 'lindex', 'ginatricot', 'carlings', 'kappahl', 'hm', 'dressmann', 'brothers', 'jackjones', 'uniqlo'] as const;
export const StoreIdSchema = z.enum(STORE_IDS);
export type StoreId = z.infer<typeof StoreIdSchema>;

/** The part of an id after the `store:` or `owned:` prefix. Kept URL-safe so ids travel in look links. */
const ID_BODY = '[A-Za-z0-9_-]{1,80}';

/** A product id: `<storeId>:<store sku or hash>`. */
export const PRODUCT_ID = new RegExp(`^(${STORE_IDS.join('|')}):${ID_BODY}$`);

/** An owned item's id: `owned:<uuid>`. */
export const OWNED_ID = new RegExp(`^owned:${ID_BODY}$`);

/** Any piece of a look: a product or an owned item. */
export const PIECE_ID = new RegExp(`^(owned|${STORE_IDS.join('|')}):${ID_BODY}$`);

export const DepartmentSchema = z.enum(['men', 'women', 'all']);
export type Department = z.infer<typeof DepartmentSchema>;

/** A list of short labels: at most 30 entries of 1 to 40 trimmed characters. */
const tagList = z.array(z.string().trim().min(1).max(40)).max(30);

const isoTimestamp = z.iso.datetime();

const productFields = z.object({
  /** `${storeId}:${store sku or url hash}`, stable across crawls. */
  id: z.string().regex(PRODUCT_ID),
  storeId: StoreIdSchema,
  storeName: z.string().min(1),
  /** Path to a monogram drawn for this project, never a retailer logo file. */
  storeLogo: z.string().min(1),
  title: z.string().min(1),
  brand: z.string(),
  category: CategorySchema,
  department: DepartmentSchema,
  priceSEK: z.number().nonnegative(),
  originalPriceSEK: z.number().nonnegative().nullable(),
  /** Derived from the two prices, never parsed from a page. */
  discountPercent: z.number().int().min(0).max(100).nullable(),
  inStock: z.boolean(),
  /** Empty until the product page has been read. */
  sizes: z.array(z.string()),
  imageUrl: z.string().min(1),
  /** Always https: a crawled link is something the user clicks. */
  productUrl: z.url({ protocol: /^https$/ }),
  fitTags: z.array(z.string()),
  colorTags: z.array(z.string()),
  styleTags: z.array(z.string()),
  /** Matches the same item across stores; null until the product page has been read. */
  gtin: z.string().min(1).nullable(),
  source: z.enum(['sample', 'crawl']),
  fetchedAt: isoTimestamp,
  detailFetchedAt: isoTimestamp.nullable(),
});

export const ProductItemSchema = productFields.refine((product) => product.id.startsWith(`${product.storeId}:`), {
  message: 'A product id must start with its own store id',
  path: ['id'],
});
export type ProductItem = z.infer<typeof ProductItemSchema>;

const budgetAmount = z.number().int().min(0).max(10_000_000);

/**
 * The shopper's own measurements. One per machine, shared across every style
 * profile — the same body whatever the style. Shown back to the user; not used
 * for ranking.
 */
const bodyFields = {
  age: z.number().int().min(13).max(120).nullable(),
  heightCm: z.number().min(100).max(250).nullable(),
  weightKg: z.number().min(30).max(300).nullable(),
  /** Free text, for example "long legs, broad shoulders". */
  proportions: z.string().max(500),
};

export const BodyProfileSchema = z.object(bodyFields);
export type BodyProfile = z.infer<typeof BodyProfileSchema>;

/** The empty body a fresh install starts with, and the fallback when none is stored. */
export const EMPTY_BODY: BodyProfile = { age: null, heightCm: null, weightKg: null, proportions: '' };

const profileFields = {
  name: z.string().trim().min(1).max(60),
  department: DepartmentSchema,
  trouserCuts: tagList,
  topFits: tagList,
  styleTags: tagList,
  palette: tagList,
  /** One phrase per rule, for example "skinny jeans". */
  exclusions: tagList,
  budgetMinSEK: budgetAmount,
  budgetMaxSEK: budgetAmount,
};

const budgetInOrder = (p: { budgetMinSEK: number; budgetMaxSEK: number }) => p.budgetMinSEK <= p.budgetMaxSEK;
const budgetOrderIssue = { message: 'Minimum budget cannot exceed maximum budget', path: ['budgetMinSEK'] };

export const StyleProfileInputSchema = z.object(profileFields).refine(budgetInOrder, budgetOrderIssue);
export type StyleProfileInput = z.infer<typeof StyleProfileInputSchema>;

export const StyleProfileSchema = z
  .object({ id: z.string().min(1), ...profileFields })
  .refine(budgetInOrder, budgetOrderIssue);
export type StyleProfile = z.infer<typeof StyleProfileSchema>;

export const OwnedItemSchema = z.object({
  id: z.string().regex(OWNED_ID),
  title: z.string().trim().min(1).max(60),
  category: CategorySchema,
  colorTags: z.array(z.string()),
  fitTags: z.array(z.string()),
  styleTags: z.array(z.string()),
  /** The user's own photo of the garment, relative to the data directory. */
  imagePath: z.string().min(1),
});
export type OwnedItem = z.infer<typeof OwnedItemSchema>;

export const LookPieceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('product'), item: ProductItemSchema, locked: z.boolean() }),
  /** An owned piece is always locked and counts as 0 kr. */
  z.object({ kind: z.literal('owned'), item: OwnedItemSchema, locked: z.literal(true) }),
]);
export type LookPiece = z.infer<typeof LookPieceSchema>;

export const BudgetVerdictSchema = z.object({
  status: z.enum(['under', 'within', 'over']),
  deltaSEK: z.number().nonnegative(),
});
export type BudgetVerdict = z.infer<typeof BudgetVerdictSchema>;

export const StoreOfferSchema = z.object({
  storeId: StoreIdSchema,
  product: ProductItemSchema,
  match: z.enum(['same', 'similar']),
});
export type StoreOffer = z.infer<typeof StoreOfferSchema>;

export const OutfitLookSchema = z.object({
  /** Deterministic hash of the piece ids. */
  id: z.string().min(1),
  title: z.string().min(1),
  /** Made by the engine, or assembled by the user. */
  origin: z.enum(['suggested', 'built']),
  pieces: z.partialRecord(CategorySchema, LookPieceSchema),
  /** Sum of product pieces only. */
  totalSEK: z.number().nonnegative(),
  budget: BudgetVerdictSchema,
  score: z.number(),
  matchReasons: z.array(z.string()),
  /** Offers in other stores, keyed by piece id. */
  alternatives: z.record(z.string(), z.array(StoreOfferSchema)),
});
export type OutfitLook = z.infer<typeof OutfitLookSchema>;
