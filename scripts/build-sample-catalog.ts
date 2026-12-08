/**
 * Generates the bundled sample catalog.
 *
 * Run with `pnpm samples`. The output is deterministic: no randomness and a
 * fixed timestamp, so running it twice produces an identical file.
 *
 * Every product here is fictional. Brands are invented, prices are
 * illustrative, images are drawn placeholders and links go to the store's
 * home page. The catalog deliberately includes garments the default profile
 * excludes (skinny jeans, band tees, logo pieces, off-palette colours) so the
 * filters have something to do, and sells most garments in several stores so
 * the price comparison has something to compare.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ProductItemSchema,
  STORES,
  discountPercent,
  type Category,
  type Department,
  type ProductItem,
  type StoreId,
} from '../packages/core/src/index';
import type { SampleBrand } from '../packages/db/src/sample-brands';

const OUTPUT = resolve(import.meta.dirname, '../packages/db/src/sample-catalog.json');
const FETCHED_AT = '2026-12-05T00:00:00.000Z';

const COLOUR_HEX: Record<string, string> = {
  black: '#1c1c1f',
  charcoal: '#3a3a40',
  'dark grey': '#55555c',
  white: '#ececec',
  blue: '#4a6fa5',
  beige: '#cbb994',
  olive: '#6b6b3a',
  red: '#a23b3b',
};

/** The second and third store selling a garment price it slightly differently. */
const STORE_PRICE_OFFSETS = [0, 50, -30];

/** Every fifth product is shown as reduced from a higher price. */
const REDUCED_EVERY = 5;
const REDUCTION_MARKUP = 1.3;

interface Garment {
  /** Which placeholder drawing to use. */
  art: string;
  category: Category;
  brand: SampleBrand;
  title: string;
  colour: keyof typeof COLOUR_HEX;
  fit: string[];
  styles: string[];
  priceSEK: number;
  stores: StoreId[];
  /** Stores list this garment under one shared product code. */
  sharedCode?: boolean;
  department?: Department;
}

const g = (
  art: string,
  category: Category,
  brand: SampleBrand,
  title: string,
  colour: keyof typeof COLOUR_HEX,
  fit: string[],
  styles: string[],
  priceSEK: number,
  stores: StoreId[],
  extra: Pick<Garment, 'sharedCode' | 'department'> = {},
): Garment => ({ art, category, brand, title, colour, fit, styles, priceSEK, stores, ...extra });

const CODE = { sharedCode: true };
const ANYONE = { department: 'all' as const };
const WOMEN = { department: 'women' as const };

const GARMENTS: Garment[] = [
  // Tops
  g('tee', 'top', 'Nordvakt', 'Boxy Tee', 'black', ['boxy'], ['dark streetwear', 'minimalist'], 249, ['zalando', 'hm', 'carlings'], CODE),
  g('tee', 'top', 'Gråzon Atelier', 'Oversized Heavy Tee', 'charcoal', ['oversized'], ['dark streetwear', 'skate'], 349, ['boozt', 'carlings']),
  g('shirt', 'top', 'Kolmörk', 'Oversized Utility Shirt', 'black', ['oversized'], ['techwear', 'utility'], 599, ['zalando', 'boozt'], CODE),
  g('hoodie', 'top', 'Fjällnatt', 'Oversized Hoodie', 'dark grey', ['oversized'], ['dark streetwear', 'skate'], 699, ['hm', 'kappahl', 'lindex']),
  g('knit', 'top', 'Skymning Lab', 'Boxy Mohair Knit', 'black', ['boxy'], ['grunge', 'post-punk'], 799, ['ginatricot', 'zalando']),
  g('tee', 'top', 'Tunnelverk', 'Mesh Long Sleeve', 'black', ['regular'], ['minimalist rave', 'techwear'], 399, ['carlings', 'boozt']),
  g('tee', 'top', 'Asfalt Studio', 'Band Tee Tour 1984', 'black', ['oversized'], ['rock', 'punk'], 299, ['carlings', 'hm']),
  g('hoodie', 'top', 'Midvinter Works', 'Logo Hoodie', 'black', ['oversized'], ['dark streetwear'], 649, ['zalando', 'kappahl']),
  g('shirt', 'top', 'Midvinter Works', 'Slim Oxford Shirt', 'white', ['slim'], ['minimalist'], 499, ['lindex', 'kappahl']),
  g('tee', 'top', 'Asfalt Studio', 'Regular Tee', 'blue', ['regular'], ['skate'], 199, ['hm', 'lindex', 'ginatricot']),
  g('knit', 'top', 'Kolmörk', 'Cropped Rib Knit', 'beige', ['cropped'], ['minimalist'], 449, ['ginatricot', 'lindex']),
  g('tee', 'top', 'Skymning Lab', 'Boxy Anime Graphic Tee', 'charcoal', ['boxy'], ['anime-inspired', 'dark streetwear'], 329, ['zalando', 'carlings']),

  // Bottoms
  g('jeans', 'bottom', 'Nordvakt', 'Wide Jeans', 'black', ['wide-leg'], ['rock', 'grunge'], 899, ['zalando', 'boozt', 'carlings'], CODE),
  g('cargo', 'bottom', 'Kolmörk', 'Baggy Cargo Trousers', 'black', ['baggy'], ['techwear', 'utility'], 999, ['boozt', 'hm'], CODE),
  g('trousers', 'bottom', 'Gråzon Atelier', 'Loose Pleated Trousers', 'charcoal', ['loose'], ['minimalist', 'post-punk'], 799, ['lindex', 'kappahl', 'ginatricot']),
  g('jeans', 'bottom', 'Fjällnatt', 'Baggy Jeans', 'dark grey', ['baggy'], ['skate', 'dark streetwear'], 749, ['hm', 'carlings']),
  g('trousers', 'bottom', 'Tunnelverk', 'Wide Parachute Trousers', 'black', ['wide-leg'], ['minimalist rave', 'techwear'], 699, ['zalando', 'ginatricot']),
  g('jeans', 'bottom', 'Asfalt Studio', 'Skinny Jeans', 'black', ['skinny'], ['rock'], 599, ['carlings', 'zalando']),
  g('jeans', 'bottom', 'Midvinter Works', 'Slim Fit Jeans', 'blue', ['slim'], ['minimalist'], 649, ['kappahl', 'lindex']),
  g('trousers', 'bottom', 'Skymning Lab', 'Straight Chinos', 'beige', ['straight'], ['workwear'], 549, ['boozt', 'kappahl']),
  g('cargo', 'bottom', 'Nordvakt', 'Loose Carpenter Trousers', 'olive', ['loose'], ['workwear', 'skate'], 699, ['hm', 'lindex']),

  // Footwear
  g('boots', 'footwear', 'Kolmörk', 'Chunky Leather Boots', 'black', [], ['rock', 'punk', 'post-punk'], 1499, ['zalando', 'boozt', 'carlings'], CODE),
  g('boots', 'footwear', 'Fjällnatt', 'Platform Combat Boots', 'black', [], ['punk', 'grunge'], 1299, ['carlings', 'hm']),
  g('sneakers', 'footwear', 'Tunnelverk', 'Tech Runner Sneakers', 'charcoal', [], ['techwear', 'minimalist rave'], 1199, ['zalando', 'boozt'], CODE),
  g('sneakers', 'footwear', 'Gråzon Atelier', 'Chunky Skate Sneakers', 'dark grey', [], ['skate', 'dark streetwear'], 899, ['hm', 'kappahl', 'lindex']),
  g('boots', 'footwear', 'Skymning Lab', 'Square Toe Chelsea Boots', 'black', [], ['minimalist', 'post-punk'], 1399, ['ginatricot', 'zalando']),
  g('sneakers', 'footwear', 'Asfalt Studio', 'Canvas Low Sneakers', 'white', [], ['skate'], 599, ['lindex', 'kappahl', 'ginatricot']),
  g('sneakers', 'footwear', 'Midvinter Works', 'Retro Runner Sneakers', 'blue', [], ['workwear'], 799, ['boozt', 'hm']),

  // Outerwear
  g('jacket', 'outerwear', 'Nordvakt', 'Oversized Bomber Jacket', 'black', ['oversized'], ['dark streetwear', 'techwear'], 1499, ['zalando', 'hm'], CODE),
  g('coat', 'outerwear', 'Skymning Lab', 'Oversized Wool Coat', 'charcoal', ['oversized'], ['minimalist', 'post-punk'], 1999, ['boozt', 'ginatricot']),
  g('jacket', 'outerwear', 'Kolmörk', 'Boxy Leather Jacket', 'black', ['boxy'], ['rock', 'punk'], 2499, ['carlings', 'zalando']),
  g('jacket', 'outerwear', 'Tunnelverk', 'Shell Jacket', 'dark grey', ['regular'], ['techwear', 'utility'], 1299, ['kappahl', 'boozt']),
  g('jacket', 'outerwear', 'Asfalt Studio', 'Denim Jacket', 'blue', ['regular'], ['workwear'], 899, ['lindex', 'hm']),
  g('coat', 'outerwear', 'Midvinter Works', 'Trench Coat', 'beige', ['regular'], ['minimalist'], 1599, ['ginatricot', 'kappahl']),
  g('jacket', 'outerwear', 'Fjällnatt', 'Boxy Coach Jacket', 'black', ['boxy'], ['skate', 'dark streetwear'], 999, ['carlings', 'lindex']),

  // Accessories
  g('bag', 'accessory', 'Tunnelverk', 'Nylon Crossbody Bag', 'black', [], ['techwear', 'utility'], 349, ['zalando', 'boozt', 'hm'], { ...CODE, ...ANYONE }),
  g('beanie', 'accessory', 'Fjällnatt', 'Rib Beanie', 'charcoal', [], ['skate', 'dark streetwear'], 149, ['hm', 'carlings', 'kappahl'], ANYONE),
  g('belt', 'accessory', 'Kolmörk', 'Studded Belt', 'black', [], ['punk', 'rock'], 299, ['carlings', 'zalando'], ANYONE),
  g('bag', 'accessory', 'Gråzon Atelier', 'Leather Tote Bag', 'black', [], ['minimalist'], 499, ['ginatricot', 'lindex'], ANYONE),
  g('beanie', 'accessory', 'Midvinter Works', 'Big Logo Beanie', 'red', [], ['skate'], 129, ['kappahl', 'lindex'], ANYONE),
  g('belt', 'accessory', 'Skymning Lab', 'Canvas Belt', 'olive', [], ['workwear'], 99, ['boozt', 'ginatricot'], ANYONE),

  // Menswear classics, sold across the newer stores (Dressmann, Brothers, Jack & Jones, Uniqlo)
  g('tee', 'top', 'Nordvakt', 'Relaxed Pocket Tee', 'black', ['regular'], ['minimalist'], 259, ['dressmann', 'brothers', 'jackjones']),
  g('jeans', 'bottom', 'Asfalt Studio', 'Regular Straight Jeans', 'blue', ['straight'], ['workwear'], 699, ['dressmann', 'brothers', 'uniqlo']),
  g('jacket', 'outerwear', 'Midvinter Works', 'Padded Puffer Jacket', 'black', ['regular'], ['minimalist'], 1299, ['dressmann', 'jackjones', 'uniqlo']),
  g('sneakers', 'footwear', 'Tunnelverk', 'Clean Court Sneakers', 'white', [], ['minimalist'], 899, ['brothers', 'jackjones', 'uniqlo']),
  g('shirt', 'top', 'Midvinter Works', 'Oxford Button-Down', 'blue', ['slim'], ['minimalist'], 549, ['dressmann', 'brothers', 'jackjones']),
  g('belt', 'accessory', 'Kolmörk', 'Leather Dress Belt', 'black', [], ['minimalist'], 299, ['dressmann', 'brothers', 'uniqlo'], ANYONE),
  g('trousers', 'bottom', 'Gråzon Atelier', 'Slim Chinos', 'beige', ['slim'], ['workwear'], 599, ['dressmann', 'jackjones', 'uniqlo']),
  g('knit', 'top', 'Skymning Lab', 'Merino Crew Knit', 'charcoal', ['regular'], ['minimalist'], 699, ['brothers', 'jackjones', 'uniqlo']),
  g('coat', 'outerwear', 'Skymning Lab', 'Wool Overcoat', 'charcoal', ['regular'], ['minimalist'], 1999, ['dressmann', 'brothers', 'jackjones']),
  g('boots', 'footwear', 'Fjällnatt', 'Leather Derby Boots', 'black', [], ['minimalist'], 1399, ['dressmann', 'brothers', 'uniqlo']),
  g('bag', 'accessory', 'Tunnelverk', 'Canvas Holdall', 'olive', [], ['utility'], 499, ['dressmann', 'jackjones', 'uniqlo'], ANYONE),
  g('cargo', 'bottom', 'Nordvakt', 'Relaxed Cargo Trousers', 'olive', ['loose'], ['utility', 'workwear'], 749, ['brothers', 'jackjones', 'uniqlo']),

  // Womenswear, across the stores that carry women's listings
  g('knit', 'top', 'Skymning Lab', 'Fitted Rib Knit', 'white', ['slim'], ['minimalist'], 399, ['zalando', 'hm', 'kappahl'], WOMEN),
  g('tee', 'top', 'Nordvakt', 'Boxy Crop Tee', 'black', ['boxy', 'cropped'], ['minimalist', 'grunge'], 279, ['lindex', 'ginatricot', 'hm'], WOMEN),
  g('shirt', 'top', 'Gråzon Atelier', 'Oversized Poplin Shirt', 'white', ['oversized'], ['minimalist', 'utility'], 549, ['zalando', 'boozt'], WOMEN),
  g('knit', 'top', 'Kolmörk', 'Regular Wool Jumper', 'charcoal', ['regular'], ['minimalist'], 599, ['kappahl', 'lindex'], WOMEN),
  g('jeans', 'bottom', 'Fjällnatt', 'Straight Leg Jeans', 'blue', ['straight'], ['minimalist', 'workwear'], 699, ['zalando', 'hm', 'ginatricot'], WOMEN),
  g('trousers', 'bottom', 'Tunnelverk', 'Wide Tailored Trousers', 'black', ['wide-leg'], ['minimalist', 'post-punk'], 749, ['boozt', 'kappahl'], WOMEN),
  g('jeans', 'bottom', 'Asfalt Studio', 'Skinny Jeans', 'black', ['skinny'], ['grunge', 'rock'], 599, ['carlings', 'lindex'], WOMEN),
  g('cargo', 'bottom', 'Nordvakt', 'Relaxed Cargo Trousers', 'olive', ['loose'], ['utility', 'workwear'], 699, ['hm', 'ginatricot'], WOMEN),
  g('boots', 'footwear', 'Kolmörk', 'Chelsea Ankle Boots', 'black', [], ['minimalist', 'post-punk'], 1299, ['zalando', 'boozt', 'kappahl'], WOMEN),
  g('sneakers', 'footwear', 'Tunnelverk', 'Clean Low Sneakers', 'white', [], ['minimalist'], 899, ['hm', 'lindex', 'ginatricot'], WOMEN),
  g('coat', 'outerwear', 'Skymning Lab', 'Longline Wool Coat', 'beige', ['regular'], ['minimalist'], 1899, ['zalando', 'kappahl'], WOMEN),
  g('jacket', 'outerwear', 'Fjällnatt', 'Boxy Denim Jacket', 'blue', ['boxy'], ['workwear', 'grunge'], 899, ['ginatricot', 'hm'], WOMEN),
  g('bag', 'accessory', 'Gråzon Atelier', 'Structured Shoulder Bag', 'black', [], ['minimalist'], 549, ['zalando', 'lindex'], WOMEN),
];

function buildCatalog(): ProductItem[] {
  const products: ProductItem[] = [];
  GARMENTS.forEach((garment, garmentIndex) => {
    garment.stores.forEach((storeId, storeIndex) => {
      const number = products.length + 1;
      const store = STORES[storeId];
      const priceSEK = garment.priceSEK + STORE_PRICE_OFFSETS[storeIndex]!;
      const originalPriceSEK =
        number % REDUCED_EVERY === 0 ? Math.round((priceSEK * REDUCTION_MARKUP) / 10) * 10 - 1 : null;

      products.push(
        ProductItemSchema.parse({
          id: `${storeId}:sample-${number}`,
          storeId,
          storeName: store.name,
          storeLogo: store.monogram,
          title: garment.title,
          brand: garment.brand,
          category: garment.category,
          department: garment.department ?? 'men',
          priceSEK,
          originalPriceSEK,
          discountPercent: discountPercent(priceSEK, originalPriceSEK),
          inStock: true,
          sizes: [],
          imageUrl: `sample:${garment.art}:${COLOUR_HEX[garment.colour]}`,
          productUrl: store.homeUrl,
          fitTags: garment.fit,
          colorTags: [garment.colour],
          styleTags: garment.styles,
          gtin: garment.sharedCode ? `sample-code-${garmentIndex + 1}` : null,
          source: 'sample',
          fetchedAt: FETCHED_AT,
          detailFetchedAt: null,
        }),
      );
    });
  });
  return products;
}

const catalog = buildCatalog();
writeFileSync(OUTPUT, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Wrote ${catalog.length} sample products to ${OUTPUT}`);
