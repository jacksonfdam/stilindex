# STILINDEX Plan A — Foundation, Engine and Web App on Sample Data

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local web app that opens on bundled sample products and looks, lets the user edit a style profile, browse products, build mixed-store looks with a budget verdict, compare stores per piece, swap pieces and add owned items.

**Architecture:** A pnpm workspace. `packages/core` holds Zod schemas, normalisation and a pure, rule-based outfit engine. `packages/db` wraps a local SQLite file. `apps/web` is a Next.js App Router app that reads through server components and mutates through validated route handlers. No crawling and no try-on in this plan.

**Tech Stack:** Node.js 22+, pnpm 10, TypeScript, Zod 4, Vitest 5, `node:sqlite`, Next.js 16.5, React 19.3 (below 19.4), Tailwind CSS 4, shadcn/ui, Motion.

**Spec:** `docs/superpowers/specs/2026-12-05-stilindex-design.md`

This is plan A of four. Plan B: crawl worker, runners, retailer modules, crawl panel. Plan C: try-on studio. Plan D: run script, Docker, README, landing page. Each later plan is written when its phase starts, because it depends on facts learned earlier (live store structure, provider behaviour).

## Global Constraints

- Everything written is English: code, comments, UI copy, commit messages.
- Microcommits: one focused change per commit, each buildable. Stage explicit file paths, never `git add -A`. No assistant attribution, trailer or footer in any commit.
- Work lands on `main`.
- Node.js 22 or later; `"engines": { "node": ">=22" }` in the root `package.json`.
- React and React DOM pinned `>=19.3.1 <19.4`.
- Prices are SEK everywhere; UI prices use a monospace face.
- Dark only: page `#0A0A0C`, raised cards `#141418`, 1px borders, emerald for positive state and action, silver for secondary text.
- The app listens on `127.0.0.1` only (`next dev -H 127.0.0.1`, same for `start`).
- Sample products: invented brands, visible SAMPLE label on every card and matrix cell, drawn placeholder art, `productUrl` equal to the store's home page.
- Store badges are text chips with a drawn monogram; no retailer logo files.
- Sample and crawled products never appear together.
- Before writing Next.js code, read the matching page under `node_modules/next/dist/docs/`.
- Before writing UI for a pattern, retrieve the Modern Web Guidance guide named in the task (`npx -y modern-web-guidance@latest retrieve "<id>"`) and apply it.
- Every route handler validates input with the shared Zod schemas and answers errors as `{ "error": { "code": string, "message": string } }` with a 4xx status.
- Workspace packages are named `@stilindex/core`, `@stilindex/db`, `@stilindex/web` and export TypeScript source directly (`"exports": { ".": "./src/index.ts" }`); `apps/web` lists them in `transpilePackages`.

## Review Focus

1. **A profile that filters out everything.** Exclusions or palette leave no candidates in a required slot: the feed must show which slot is empty and why, not a blank page or an error. (Tests in Task 4 and Task 8.)
2. **Nonsense budget input.** Minimum above maximum, negative, empty or non-numeric values in the profile form must be rejected with a message, never stored and never produce `NaN` totals. (Tests in Task 1 and Task 10.)
3. **Stale or malformed look links.** `/look?pieces=` with unknown ids, duplicates, too many ids or junk must render the pieces that still exist and mark the rest "no longer listed". (Tests in Task 11.)
4. **Real-world price and text formats.** Non-breaking spaces, `1.299,00 kr`, `1299:-`, "Från 499 kr", Swedish characters and mixed case must parse to the right number or `null`, never `NaN`. (Tests in Task 2.)
5. **Hostile or wrong owned-item uploads.** A non-image file, an oversized file, or a crafted filename must be rejected or neutralised; the stored name is always generated. (Tests in Task 13.)

---

## File Structure

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, eslint.config.mjs, vitest.config.ts, LICENSE
packages/core/src/
  schema.ts        Zod schemas and inferred types
  stores.ts        the seven stores: names, home URLs, hosts, monogram paths
  defaults.ts      DEFAULT_PROFILE, slot lists
  price.ts         parseSEK, discountPercent, formatSEK
  vocab.ts         colour, fit and style vocabularies; Swedish/English keyword maps
  tags.ts          deriveTags, deriveCategory
  engine/budget.ts     budgetVerdict
  engine/filter.ts     matchesExclusion, filterCandidates
  engine/score.ts      scoreItem
  engine/look.ts       lookId, buildLook
  engine/assemble.ts   suggestLooks, completeLook, slotCounts
  engine/swap.ts       swapCandidates
  engine/offers.ts     normalizeTitle, findOffers, attachOffers
  index.ts
packages/db/src/
  paths.ts         resolveDataDir
  connection.ts    openDb, migrations
  products.ts      product queries, catalog mode
  profiles.ts      profile queries
  owned.ts         owned item queries
  seed.ts          seedIfEmpty
  index.ts
scripts/build-sample-catalog.ts
data/sample-catalog.json
apps/web/
  app/layout.tsx, app/globals.css
  app/page.tsx                 feed
  app/browse/page.tsx          product rows
  app/look/page.tsx            look detail and matrix
  app/api/profiles/route.ts, app/api/profiles/[id]/route.ts, app/api/profiles/[id]/activate/route.ts
  app/api/looks/complete/route.ts, app/api/swap/route.ts
  app/api/owned/route.ts, app/api/owned/[id]/route.ts, app/api/owned/[id]/image/route.ts
  lib/server/context.ts        db handle, active profile, active catalog
  lib/server/looks.ts          resolveLook
  lib/server/http.ts           jsonError, parseBody
  lib/pieces.ts                encodePieces, decodePieces
  lib/builder.ts               builderReducer and storage
  components/shell/, components/product/, components/look/, components/builder/, components/profile/
  public/monograms/<storeId>.svg
```

---

### Task 1: Workspace and core schemas

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.mjs`, `vitest.config.ts`, `LICENSE` (MIT)
- Create: `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/src/schema.ts`, `packages/core/src/stores.ts`, `packages/core/src/defaults.ts`, `packages/core/src/index.ts`
- Test: `packages/core/src/schema.test.ts`

**Interfaces:**
- Produces: `CategorySchema`, `StoreIdSchema`, `DepartmentSchema`, `ProductItemSchema`, `StyleProfileSchema`, `StyleProfileInputSchema` (profile without `id`), `OwnedItemSchema`, `LookPieceSchema`, `OutfitLookSchema`, `StoreOfferSchema`, and the inferred types `Category`, `StoreId`, `Department`, `ProductItem`, `StyleProfile`, `StyleProfileInput`, `OwnedItem`, `LookPiece`, `OutfitLook`, `StoreOffer`, `BudgetVerdict`. Field names and types exactly as in spec section 5.
- Produces: `CATEGORIES: Category[]` in the order `top, outerwear, bottom, footwear, accessory`; `REQUIRED_SLOTS = ['top','bottom','footwear']`; `OPTIONAL_SLOTS = ['outerwear','accessory']`.
- Produces: `STORE_IDS: StoreId[]`; `STORES: Record<StoreId, { id: StoreId; name: string; homeUrl: string; hosts: string[]; monogram: string }>`. Home URLs are the entry points in spec section 6; H&M uses `https://www2.hm.com/sv_se/` with a comment that plan B confirms it. `monogram` is `/monograms/<id>.svg`.
- Produces: `DEFAULT_PROFILE: StyleProfileInput` — name `Dark streetwear`, department `men`, `trouserCuts` `['wide-leg','baggy','loose']`, `topFits` `['oversized','boxy']`, `styleTags` `['rock','punk','post-punk','dark streetwear','techwear','minimalist rave','anime-inspired']`, `palette` `['black','charcoal','dark grey']`, `exclusions` `['band tees','large logos','skinny jeans']`, `budgetMinSEK` 2000, `budgetMaxSEK` 4500, the demographic fields `null`, `proportions` `''`.

Root scripts: `dev` (`pnpm --filter @stilindex/web dev`), `test` (`vitest run`), `typecheck` (`pnpm -r typecheck`), `lint` (`eslint .`). Root `vitest.config.ts` uses `projects` for `packages/*` and `apps/web`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, ProductItemSchema, STORE_IDS, STORES, StyleProfileInputSchema } from './index';

const product = {
  id: 'zalando:abc', storeId: 'zalando', storeName: 'Zalando', storeLogo: '/monograms/zalando.svg',
  title: 'Wide jeans', brand: 'Nordvakt', category: 'bottom', department: 'men',
  priceSEK: 899, originalPriceSEK: null, discountPercent: null, inStock: true, sizes: [],
  imageUrl: 'sample:wide-jeans:#1c1c1f', productUrl: 'https://www.zalando.se/man-home/',
  fitTags: ['wide-leg'], colorTags: ['black'], styleTags: ['rock'], gtin: null,
  source: 'sample', fetchedAt: '2026-12-05T00:00:00.000Z', detailFetchedAt: null,
};

describe('schemas', () => {
  it('accepts a valid product', () => expect(ProductItemSchema.parse(product)).toEqual(product));
  it('rejects a negative or non-finite price', () => {
    expect(ProductItemSchema.safeParse({ ...product, priceSEK: -1 }).success).toBe(false);
    expect(ProductItemSchema.safeParse({ ...product, priceSEK: Number.NaN }).success).toBe(false);
  });
  it('has seven stores, each with a home URL and hosts', () => {
    expect(STORE_IDS).toHaveLength(7);
    for (const id of STORE_IDS) {
      expect(new URL(STORES[id].homeUrl).protocol).toBe('https:');
      expect(STORES[id].hosts.length).toBeGreaterThan(0);
    }
  });
  it('accepts the default profile', () => expect(StyleProfileInputSchema.safeParse(DEFAULT_PROFILE).success).toBe(true));
  it('rejects a budget whose minimum exceeds its maximum', () =>
    expect(StyleProfileInputSchema.safeParse({ ...DEFAULT_PROFILE, budgetMinSEK: 5000, budgetMaxSEK: 4000 }).success).toBe(false));
  it('rejects negative, non-numeric and absurd budgets', () => {
    for (const bad of [-1, Number.NaN, '3000', 10_000_001])
      expect(StyleProfileInputSchema.safeParse({ ...DEFAULT_PROFILE, budgetMaxSEK: bad }).success).toBe(false);
  });
  it('rejects more than 30 tags or a tag longer than 40 characters', () => {
    expect(StyleProfileInputSchema.safeParse({ ...DEFAULT_PROFILE, styleTags: Array(31).fill('x') }).success).toBe(false);
    expect(StyleProfileInputSchema.safeParse({ ...DEFAULT_PROFILE, exclusions: ['x'.repeat(41)] }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm install && pnpm vitest run packages/core/src/schema.test.ts`
Expected: FAIL, module `./index` not found.

- [ ] **Step 3: Create the workspace files and implement `schema.ts`, `stores.ts`, `defaults.ts`, `index.ts`**

Bounds the schemas enforce: `priceSEK` finite and `>= 0`; budgets integers in `0..10_000_000` with `min <= max`; `age` 13–120, `heightCm` 100–250, `weightKg` 30–300, each nullable; every string array at most 30 entries of 1–40 trimmed characters; `name` 1–60 characters; `proportions` at most 500.

- [ ] **Step 4: Run tests, typecheck and lint**

Run: `pnpm vitest run packages/core && pnpm typecheck && pnpm lint`
Expected: all pass.

- [ ] **Step 5: Commit**

Three commits with explicit paths: workspace tooling (`chore: set up pnpm workspace and tooling`), licence (`chore: add MIT licence`), core schemas and stores (`feat(core): add schemas, stores and default profile`).

---

### Task 2: Price and tag normalisation

**Files:**
- Create: `packages/core/src/price.ts`, `packages/core/src/vocab.ts`, `packages/core/src/tags.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/price.test.ts`, `packages/core/src/tags.test.ts`

**Interfaces:**
- Produces: `parseSEK(text: string): number | null`, `discountPercent(priceSEK: number, originalPriceSEK: number | null): number | null` (whole percent, `null` unless original is greater than price), `formatSEK(value: number): string`.
- Produces: `COLOR_VOCAB`, `FIT_VOCAB`, `STYLE_VOCAB` (string arrays), `deriveTags(text: string): { fitTags: string[]; colorTags: string[]; styleTags: string[] }`, `deriveCategory(text: string): Category | null`.

Vocabularies: colours `black, charcoal, dark grey, grey, white, off-white, navy, blue, green, olive, brown, beige, red, purple, pink, yellow, orange, silver`; fits `wide-leg, baggy, loose, straight, slim, skinny, oversized, boxy, regular, cropped, relaxed`; styles `rock, punk, post-punk, dark streetwear, techwear, minimalist rave, anime-inspired, workwear, minimalist, grunge, skate, utility`. `vocab.ts` also maps Swedish and English keywords to these (for example `svart`→black, `mörkgrå`→dark grey, `antracit`→charcoal, `vida`/`vid`/`wide`→wide-leg, `ledig`→loose, `oversize`→oversized, `boxig`→boxy) and garment keywords to categories (for example `jeans`, `byxor`, `cargo`→bottom; `kängor`, `boots`, `sneakers`, `skor`→footwear; `jacka`, `kappa`, `coat`, `jacket`, `parka`→outerwear (the Swedish `rock`, a coat, is left out on purpose because it collides with the style tag); `väska`, `mössa`, `bälte`, `bag`, `beanie`, `belt`→accessory; `t-shirt`, `hoodie`, `skjorta`, `tröja`, `shirt`, `knit`→top).

Matching is case-insensitive, on word boundaries, after Unicode normalisation; the longest keyword wins, so `mörkgrå` yields only `dark grey`.

- [ ] **Step 1: Write the failing tests**

```ts
// price.test.ts
it.each([
  ['1 299 kr', 1299], ['1 299 kr', 1299], ['1.299,00 kr', 1299], ['1299:-', 1299],
  ['499,50 kr', 499.5], ['Från 499 kr', 499], ['SEK 2 000', 2000], ['899', 899],
])('parses %s', (text, value) => expect(parseSEK(text)).toBe(value));
it.each(['', 'kr', 'Slutsåld', '—'])('returns null for %s', (text) => expect(parseSEK(text)).toBeNull());
it('never returns NaN', () => expect(Number.isNaN(parseSEK('1..2,,3 kr') ?? 0)).toBe(false));
it('computes whole-percent discounts', () => {
  expect(discountPercent(149.9, 249)).toBe(40);
  expect(discountPercent(299, null)).toBeNull();
  expect(discountPercent(299, 299)).toBeNull();
  expect(discountPercent(299, 199)).toBeNull();
});
it('formats with a thousands gap and kr', () => expect(formatSEK(1299)).toMatch(/^1\s299 kr$/));

// tags.test.ts
it('reads Swedish fit and colour words', () => {
  const t = deriveTags('Vida jeans svart');
  expect(t.fitTags).toContain('wide-leg');
  expect(t.colorTags).toEqual(['black']);
});
it('prefers the longest colour keyword', () => expect(deriveTags('Mörkgrå oversized hoodie').colorTags).toEqual(['dark grey']));
it('is case-insensitive and ignores substrings', () => {
  expect(deriveTags('BAGGY CARGO').fitTags).toEqual(['baggy']);
  expect(deriveTags('Blackberry print').colorTags).toEqual([]);
});
it.each([
  ['Vida jeans', 'bottom'], ['Kängor chunky', 'footwear'], ['Hoodie', 'top'],
  ['Bomberjacka', 'outerwear'], ['Väska i nylon', 'accessory'],
])('categorises %s', (text, cat) => expect(deriveCategory(text)).toBe(cat));
it('returns null for a non-garment', () => expect(deriveCategory('Presentkort')).toBeNull());
```

`Bomberjacka` must match through the `jacka` suffix: category keywords, unlike colours, may match as a word ending.

- [ ] **Step 2: Run and see them fail**

Run: `pnpm vitest run packages/core/src/price.test.ts packages/core/src/tags.test.ts`
Expected: FAIL, functions not exported.

- [ ] **Step 3: Implement `price.ts`, `vocab.ts`, `tags.ts` and export them**

`parseSEK` takes the first number in the text; a comma followed by one or two digits at the end of the number is a decimal separator, dots and spaces are thousands separators. `formatSEK` uses `Intl.NumberFormat('sv-SE', { maximumFractionDigits: 0 })` plus ` kr`.

- [ ] **Step 4: Run tests**

Run: `pnpm vitest run packages/core`
Expected: PASS.

- [ ] **Step 5: Commit**

`feat(core): parse and format SEK prices`, then `feat(core): derive tags and categories from product text`.

---

### Task 3: Budget verdict, exclusion filter, item score

**Files:**
- Create: `packages/core/src/engine/budget.ts`, `engine/filter.ts`, `engine/score.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/engine/budget.test.ts`, `engine/filter.test.ts`, `engine/score.test.ts`
- Create: `packages/core/src/testing/fixtures.ts` (a `makeProduct(overrides)` factory and `profile` built from `DEFAULT_PROFILE` with id `p1`)

**Interfaces:**
- Consumes: Task 1 types, Task 2 `deriveTags`.
- Produces: `budgetVerdict(totalSEK: number, minSEK: number, maxSEK: number): BudgetVerdict`.
- Produces: `matchesExclusion(item: { title: string; brand: string; fitTags: string[]; colorTags: string[]; styleTags: string[] }, phrase: string): boolean`; `filterCandidates(items: ProductItem[], profile: StyleProfile): ProductItem[]`.
- Produces: `scoreItem(item: ProductItem | OwnedItem, profile: StyleProfile): number` in `0..1`.

Exclusion matching: lower-case the phrase, split into words, drop the filler words `no, large, big, huge, any`, strip a trailing `s`. Each remaining word must be found, on a word boundary, in the item's title, brand or tags, where a word also matches through its synonyms: `skinny`↔`slim fit`, `tee`↔`t-shirt`↔`tshirt`, `band`↔`merch`↔`tour`, `logo`↔`logotype`↔`branded`, `jean`↔`jeans`↔`denim`. All words must match.

`filterCandidates` keeps items that are in stock, match the department (`all` on either side matches), and match no exclusion.

Score is `0.4 × palette + 0.35 × style + 0.25 × fit`. Palette: 1 if any colour tag is in the profile palette, 0.5 if the item has no colour tags, else 0. Style: shared style tags divided by `min(3, profile.styleTags.length)`, capped at 1, and 0 when the profile has none. Fit: for `bottom` compare with `trouserCuts`, for `top` and `outerwear` with `topFits`; 1 on any overlap, 0 on none, 0.5 when the item has no fit tags; always 0.5 for `footwear` and `accessory`.

- [ ] **Step 1: Write the failing tests**

```ts
// budget.test.ts
it('reports under, within and over with the difference', () => {
  expect(budgetVerdict(1800, 2000, 4500)).toEqual({ status: 'under', deltaSEK: 200 });
  expect(budgetVerdict(2000, 2000, 4500)).toEqual({ status: 'within', deltaSEK: 0 });
  expect(budgetVerdict(4500, 2000, 4500)).toEqual({ status: 'within', deltaSEK: 0 });
  expect(budgetVerdict(4820, 2000, 4500)).toEqual({ status: 'over', deltaSEK: 320 });
});

// filter.test.ts
const p = (title: string, extra = {}) => makeProduct({ title, ...extra });
it.each([
  ['Slim fit jeans', 'skinny jeans', true], ['Skinny Jeans svart', 'skinny jeans', true],
  ['Wide jeans', 'skinny jeans', false], ['Skinny chinos', 'skinny jeans', false],
  ['Band T-shirt Tour 1984', 'band tees', true], ['Waistband tee', 'band tees', false],
  ['Logo hoodie', 'large logos', true], ['Plain hoodie', 'large logos', false],
])('%s vs "%s" is %s', (title, phrase, expected) => expect(matchesExclusion(p(title), phrase)).toBe(expected));
it('drops excluded, out-of-stock and wrong-department items', () => {
  const kept = filterCandidates([
    p('Wide jeans', { id: 'a' }), p('Skinny jeans', { id: 'b' }),
    p('Boxy tee', { id: 'c', inStock: false }), p('Wrap dress', { id: 'd', department: 'women' }),
    p('Scarf', { id: 'e', department: 'all' }),
  ], profile);
  expect(kept.map((i) => i.id)).toEqual(['a', 'e']);
});
it('an empty exclusion phrase matches nothing', () => expect(matchesExclusion(p('Anything'), '  ')).toBe(false));

// score.test.ts
it('scores palette, style and fit by weight', () => {
  const item = makeProduct({ category: 'bottom', colorTags: ['black'], styleTags: [], fitTags: ['wide-leg'] });
  expect(scoreItem(item, profile)).toBeCloseTo(0.65, 5);
});
it('ranks an on-profile piece above an off-profile one', () => {
  const on = makeProduct({ category: 'bottom', colorTags: ['black'], styleTags: ['rock', 'punk'], fitTags: ['baggy'] });
  const off = makeProduct({ category: 'bottom', colorTags: ['blue'], styleTags: [], fitTags: ['slim'] });
  expect(scoreItem(on, profile)).toBeGreaterThan(scoreItem(off, profile));
});
it('treats missing tags as neutral, not as a mismatch', () => {
  const bare = makeProduct({ category: 'footwear', colorTags: [], styleTags: [], fitTags: [] });
  expect(scoreItem(bare, profile)).toBeCloseTo(0.4 * 0.5 + 0.25 * 0.5, 5);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `pnpm vitest run packages/core/src/engine`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement the three modules and export them**

- [ ] **Step 4: Run tests**

Run: `pnpm vitest run packages/core`
Expected: PASS.

- [ ] **Step 5: Commit**

One commit per module: `feat(core): add budget verdict`, `feat(core): filter candidates by profile exclusions`, `feat(core): score items against a profile`.

---

### Task 4: Looks — build, suggest, complete, swap

**Files:**
- Create: `packages/core/src/engine/look.ts`, `engine/assemble.ts`, `engine/swap.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/engine/look.test.ts`, `engine/assemble.test.ts`, `engine/swap.test.ts`

**Interfaces:**
- Consumes: Task 3 `budgetVerdict`, `scoreItem`; Task 1 slot lists.
- Produces:
  - `type Slots = Partial<Record<Category, LookPiece>>`
  - `lookId(pieceIds: string[]): string` — `lk_` plus eight hex digits of 32-bit FNV-1a over the sorted ids joined with `|`. Pure TypeScript, no Node built-ins, so it runs in the browser.
  - `buildLook(pieces: Slots, profile: StyleProfile, origin: 'suggested' | 'built'): OutfitLook` — `totalSEK` sums product pieces only; `alternatives` starts empty; `title` is `<most shared style tag, or "Everyday"> · <most common colour, capitalised>`; at most three `matchReasons`.
  - `suggestLooks(input: { candidates: ProductItem[]; profile: StyleProfile; limit: number }): OutfitLook[]`
  - `type CompleteResult = { ok: true; look: OutfitLook } | { ok: false; reason: 'no-candidates'; slot: Category } | { ok: false; reason: 'over-budget' }`
  - `completeLook(input: { locked: Slots; candidates: ProductItem[]; profile: StyleProfile }): CompleteResult`
  - `slotCounts(candidates: ProductItem[]): Record<Category, number>`
  - `swapCandidates(input: { look: OutfitLook; slot: Category; candidates: ProductItem[]; profile: StyleProfile; limit?: number }): ProductItem[]` (default limit 8)

The search, shared by suggest and complete:

1. For each slot take the 12 highest-scoring candidates of that category (ties by `id` ascending). A locked slot has exactly its locked piece.
2. Enumerate every combination of the required slots.
3. For each, try to add the best-scoring outerwear, then the best-scoring accessory, each only if the total stays at or under `budgetMaxSEK`. Locked optional slots are always present.
4. Look score is the mean item score, plus `0.1 ×` the share of pieces carrying the look's most common colour, plus `0.1 ×` the share carrying its most shared style tag.
5. `suggestLooks` keeps only combinations whose verdict is `within`, sorts by score descending then `id`, and picks greedily so that no product appears in more than two returned looks, up to `limit`.
6. `completeLook` keeps combinations whose total is at or under the maximum (under the minimum is allowed, since the user is choosing) and returns the best. A required slot with neither a locked piece nor a candidate gives `no-candidates` with that slot; no combination at or under the maximum gives `over-budget`.

`swapCandidates` returns products of the slot's category, other than the current piece, whose substitution keeps the total at or under the maximum, sorted by score descending then price ascending.

- [ ] **Step 1: Write the failing tests**

```ts
// look.test.ts
it('gives the same id for the same pieces in any order', () => {
  expect(lookId(['b', 'a'])).toBe(lookId(['a', 'b']));
  expect(lookId(['a', 'b'])).toMatch(/^lk_[0-9a-f]{8}$/);
  expect(lookId(['a', 'c'])).not.toBe(lookId(['a', 'b']));
});
it('counts owned pieces as 0 kr', () => {
  const look = buildLook({
    top: { kind: 'product', item: makeProduct({ category: 'top', priceSEK: 300 }), locked: false },
    footwear: { kind: 'owned', item: makeOwned({ category: 'footwear' }), locked: true },
  }, profile, 'built');
  expect(look.totalSEK).toBe(300);
  expect(look.budget).toEqual({ status: 'under', deltaSEK: 1700 });
  expect(look.matchReasons.length).toBeLessThanOrEqual(3);
});

// assemble.test.ts — `wardrobe(n)` builds n on-profile products per category at 900, 400, 1000, 1200, 300 kr
it('suggests only looks inside the budget, each with the three required slots', () => {
  const looks = suggestLooks({ candidates: wardrobe(6), profile, limit: 5 });
  expect(looks.length).toBeGreaterThan(0);
  for (const l of looks) {
    expect(l.budget.status).toBe('within');
    expect(l.origin).toBe('suggested');
    for (const slot of ['top', 'bottom', 'footwear'] as const) expect(l.pieces[slot]).toBeDefined();
  }
});
it('uses no product in more than two looks', () => {
  const uses = new Map<string, number>();
  for (const l of suggestLooks({ candidates: wardrobe(6), profile, limit: 8 }))
    for (const piece of Object.values(l.pieces)) uses.set(piece.item.id, (uses.get(piece.item.id) ?? 0) + 1);
  expect(Math.max(...uses.values())).toBeLessThanOrEqual(2);
});
it('is deterministic', () =>
  expect(suggestLooks({ candidates: wardrobe(6), profile, limit: 5 }).map((l) => l.id))
    .toEqual(suggestLooks({ candidates: [...wardrobe(6)].reverse(), profile, limit: 5 }).map((l) => l.id)));
it('returns nothing when a required slot is empty or nothing fits the budget', () => {
  expect(suggestLooks({ candidates: wardrobe(6).filter((i) => i.category !== 'footwear'), profile, limit: 5 })).toEqual([]);
  expect(suggestLooks({ candidates: wardrobe(6), profile: { ...profile, budgetMinSEK: 0, budgetMaxSEK: 100 }, limit: 5 })).toEqual([]);
  expect(suggestLooks({ candidates: [], profile, limit: 5 })).toEqual([]);
});
it('counts candidates per slot, including zeros', () =>
  expect(slotCounts(wardrobe(2).filter((i) => i.category !== 'bottom')))
    .toEqual({ top: 2, outerwear: 2, bottom: 0, footwear: 2, accessory: 2 }));
it('completes around locked pieces and keeps them', () => {
  const lockedTop = makeProduct({ id: 'hm:top', storeId: 'hm', category: 'top', priceSEK: 299 });
  const r = completeLook({ locked: { top: { kind: 'product', item: lockedTop, locked: true } }, candidates: wardrobe(4), profile });
  expect(r.ok && r.look.pieces.top?.item.id).toBe('hm:top');
  expect(r.ok && r.look.totalSEK).toBeLessThanOrEqual(4500);
  expect(r.ok && r.look.origin).toBe('built');
});
it('names the empty slot or reports over-budget', () => {
  expect(completeLook({ locked: {}, candidates: wardrobe(4).filter((i) => i.category !== 'bottom'), profile }))
    .toEqual({ ok: false, reason: 'no-candidates', slot: 'bottom' });
  const pricey = makeProduct({ category: 'top', priceSEK: 9000 });
  expect(completeLook({ locked: { top: { kind: 'product', item: pricey, locked: true } }, candidates: wardrobe(4), profile }))
    .toEqual({ ok: false, reason: 'over-budget' });
});

// swap.test.ts
it('offers same-slot replacements that keep the look at or under the maximum', () => {
  const [look] = suggestLooks({ candidates: wardrobe(6), profile, limit: 1 });
  const current = look.pieces.bottom!.item as ProductItem;
  const options = swapCandidates({ look, slot: 'bottom', candidates: [...wardrobe(6), makeProduct({ id: 'x:gold', category: 'bottom', priceSEK: 8000 })], profile });
  expect(options.every((o) => o.category === 'bottom' && o.id !== current.id)).toBe(true);
  expect(options.some((o) => o.id === 'x:gold')).toBe(false);
  expect(options.length).toBeLessThanOrEqual(8);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `pnpm vitest run packages/core/src/engine`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `look.ts`, `assemble.ts`, `swap.ts`; add `makeOwned` and `wardrobe` to `testing/fixtures.ts`; export**

- [ ] **Step 4: Run tests**

Run: `pnpm vitest run packages/core`
Expected: PASS.

- [ ] **Step 5: Commit**

`feat(core): build looks with totals and budget verdicts`, `feat(core): suggest and complete looks within budget`, `feat(core): rank swap candidates for a slot`.

---

### Task 5: Cross-store offers

**Files:**
- Create: `packages/core/src/engine/offers.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/engine/offers.test.ts`

**Interfaces:**
- Produces: `normalizeTitle(brand: string, title: string): string` — lower case, diacritics removed, colour vocabulary words and punctuation removed, whitespace collapsed.
- Produces: `findOffers(piece: ProductItem, catalog: ProductItem[]): StoreOffer[]` — at most one offer per other store: a `same` match when the GTINs are equal and non-null or the normalised titles are equal; otherwise the cheapest `similar` product (same category, at least one shared fit or colour tag, strictly cheaper than the piece). Sorted by price ascending.
- Produces: `attachOffers(look: OutfitLook, catalog: ProductItem[]): OutfitLook` — fills `alternatives`, keyed by piece id, for product pieces only.

- [ ] **Step 1: Write the failing test**

```ts
const jeans = makeProduct({ id: 'zalando:1', storeId: 'zalando', brand: 'Nordvakt', title: 'Wide Jeans Svart', priceSEK: 899, gtin: '7300000000011', fitTags: ['wide-leg'], colorTags: ['black'], category: 'bottom' });
it('matches the same item by GTIN, else by brand and title', () => {
  const offers = findOffers(jeans, [
    jeans,
    makeProduct({ id: 'boozt:9', storeId: 'boozt', brand: 'Other', title: 'Renamed', priceSEK: 949, gtin: '7300000000011', category: 'bottom' }),
    makeProduct({ id: 'carlings:4', storeId: 'carlings', brand: 'NORDVAKT', title: 'Wide jeans – svart', priceSEK: 799, category: 'bottom' }),
  ]);
  expect(offers.map((o) => [o.storeId, o.match])).toEqual([['carlings', 'same'], ['boozt', 'same']]);
});
it('falls back to the cheapest similar, cheaper product per store', () => {
  const offers = findOffers(jeans, [
    makeProduct({ id: 'hm:1', storeId: 'hm', title: 'Baggy cargo', priceSEK: 499, category: 'bottom', colorTags: ['black'] }),
    makeProduct({ id: 'hm:2', storeId: 'hm', title: 'Loose jeans', priceSEK: 399, category: 'bottom', fitTags: ['wide-leg'] }),
    makeProduct({ id: 'hm:3', storeId: 'hm', title: 'Pricey jeans', priceSEK: 1500, category: 'bottom', colorTags: ['black'] }),
    makeProduct({ id: 'lindex:1', storeId: 'lindex', title: 'Black tee', priceSEK: 99, category: 'top', colorTags: ['black'] }),
  ]);
  expect(offers).toHaveLength(1);
  expect(offers[0]).toMatchObject({ storeId: 'hm', match: 'similar', product: { id: 'hm:2' } });
});
it('never offers the piece itself or its own store', () =>
  expect(findOffers(jeans, [jeans, makeProduct({ id: 'zalando:2', storeId: 'zalando', category: 'bottom', priceSEK: 100, colorTags: ['black'] })])).toEqual([]));
it('attaches offers for product pieces only', () => {
  const look = buildLook({ bottom: { kind: 'product', item: jeans, locked: false }, footwear: { kind: 'owned', item: makeOwned({ category: 'footwear' }), locked: true } }, profile, 'built');
  expect(Object.keys(attachOffers(look, [jeans]).alternatives)).toEqual(['zalando:1']);
});
```

- [ ] **Step 2: Run and see it fail** — `pnpm vitest run packages/core/src/engine/offers.test.ts`, expected FAIL.
- [ ] **Step 3: Implement `offers.ts` and export**
- [ ] **Step 4: Run tests** — `pnpm vitest run packages/core`, expected PASS.
- [ ] **Step 5: Commit** — `feat(core): find same and similar offers across stores`.

---

### Task 6: Local database

**Files:**
- Create: `packages/db/package.json`, `packages/db/tsconfig.json`, `packages/db/src/paths.ts`, `connection.ts`, `products.ts`, `profiles.ts`, `owned.ts`, `index.ts`
- Test: `packages/db/src/products.test.ts`, `profiles.test.ts`, `owned.test.ts`, `paths.test.ts`

**Interfaces:**
- Produces: `resolveDataDir(): string` — `STILINDEX_DATA_DIR` when set, otherwise the `data` directory beside the nearest ancestor `pnpm-workspace.yaml`.
- Produces: `type Db` and `openDb(file?: string): Db` — default `<dataDir>/stilindex.db`; `':memory:'` for tests; enables WAL and foreign keys and runs migrations tracked by `PRAGMA user_version`.
- Produces: `upsertProducts(db: Db, items: ProductItem[]): void`, `getProducts(db: Db, ids: string[]): ProductItem[]`, `catalogMode(db: Db): 'sample' | 'live'` (`live` when any row has source `crawl`), `activeCatalog(db: Db): ProductItem[]` (rows of the current mode only), `deleteCrawled(db: Db): void`.
- Produces: `listProfiles(db: Db): StyleProfile[]`, `getActiveProfile(db: Db): StyleProfile | null`, `createProfile(db: Db, input: StyleProfileInput): StyleProfile`, `updateProfile(db: Db, id: string, input: StyleProfileInput): StyleProfile | null`, `deleteProfile(db: Db, id: string): boolean`, `setActiveProfile(db: Db, id: string): boolean`, and `class LastProfileError extends Error`.
- Produces: `listOwned(db: Db): OwnedItem[]`, `getOwned(db: Db, id: string): OwnedItem | null`, `addOwned(db: Db, item: OwnedItem): void`, `deleteOwned(db: Db, id: string): OwnedItem | null`.

Uses `DatabaseSync` from `node:sqlite`. If Vitest cannot resolve `node:sqlite`, load it with `createRequire(import.meta.url)('node:sqlite')`. Tables: `products(id primary key, store_id, category, source, data)`, `profiles(id primary key, is_active, data)`, `owned_items(id primary key, data)`; `data` is the JSON of the validated object and is re-validated on read. The first profile created becomes active. Deleting the active profile activates another; deleting the only profile throws `LastProfileError`.

- [ ] **Step 1: Write the failing tests**

```ts
// products.test.ts
it('upserts by id and reads back identical products', () => {
  const db = openDb(':memory:');
  upsertProducts(db, [makeProduct({ id: 'a', priceSEK: 100 })]);
  upsertProducts(db, [makeProduct({ id: 'a', priceSEK: 120 })]);
  expect(getProducts(db, ['a', 'missing']).map((p) => p.priceSEK)).toEqual([120]);
});
it('never mixes sample and crawled rows', () => {
  const db = openDb(':memory:');
  upsertProducts(db, [makeProduct({ id: 's', source: 'sample' })]);
  expect(catalogMode(db)).toBe('sample');
  expect(activeCatalog(db).map((p) => p.id)).toEqual(['s']);
  upsertProducts(db, [makeProduct({ id: 'c', source: 'crawl' })]);
  expect(catalogMode(db)).toBe('live');
  expect(activeCatalog(db).map((p) => p.id)).toEqual(['c']);
  deleteCrawled(db);
  expect(catalogMode(db)).toBe('sample');
});

// profiles.test.ts
it('activates the first profile and switches on request', () => {
  const db = openDb(':memory:');
  const a = createProfile(db, DEFAULT_PROFILE);
  const b = createProfile(db, { ...DEFAULT_PROFILE, name: 'Second' });
  expect(getActiveProfile(db)?.id).toBe(a.id);
  expect(setActiveProfile(db, b.id)).toBe(true);
  expect(setActiveProfile(db, 'nope')).toBe(false);
  expect(getActiveProfile(db)?.id).toBe(b.id);
});
it('keeps an active profile after deletion and refuses to delete the last one', () => {
  const db = openDb(':memory:');
  const a = createProfile(db, DEFAULT_PROFILE);
  const b = createProfile(db, { ...DEFAULT_PROFILE, name: 'Second' });
  expect(deleteProfile(db, a.id)).toBe(true);
  expect(getActiveProfile(db)?.id).toBe(b.id);
  expect(() => deleteProfile(db, b.id)).toThrow(LastProfileError);
});
it('returns null when updating an unknown profile', () => expect(updateProfile(openDb(':memory:'), 'x', DEFAULT_PROFILE)).toBeNull());

// owned.test.ts
it('adds, lists and deletes owned items', () => {
  const db = openDb(':memory:');
  const item = makeOwned({ id: 'owned:1' });
  addOwned(db, item);
  expect(listOwned(db)).toEqual([item]);
  expect(deleteOwned(db, 'owned:1')).toEqual(item);
  expect(deleteOwned(db, 'owned:1')).toBeNull();
});

// paths.test.ts
it('prefers STILINDEX_DATA_DIR and otherwise finds the workspace data directory', () => {
  vi.stubEnv('STILINDEX_DATA_DIR', '/tmp/stil');
  expect(resolveDataDir()).toBe('/tmp/stil');
  vi.unstubAllEnvs();
  expect(resolveDataDir()).toMatch(/[\\/]data$/);
});
```

`makeProduct` and `makeOwned` are imported from `@stilindex/core/testing` (add that export to `packages/core/package.json`).

- [ ] **Step 2: Run and see them fail** — `pnpm vitest run packages/db`, expected FAIL.
- [ ] **Step 3: Implement the package**
- [ ] **Step 4: Run tests and typecheck** — `pnpm vitest run packages/db && pnpm typecheck`, expected PASS.
- [ ] **Step 5: Commit** — `feat(db): open a local SQLite database with migrations`, `feat(db): store products and derive the catalog mode`, `feat(db): store profiles with one active`, `feat(db): store owned items`.

---

### Task 7: Sample catalog and seeding

**Files:**
- Create: `packages/db/src/sample-brands.ts`, `scripts/build-sample-catalog.ts`, `data/sample-catalog.json` (generated, committed), `packages/db/src/seed.ts`
- Modify: `packages/db/src/index.ts`, root `package.json` (script `samples`: `tsx scripts/build-sample-catalog.ts`)
- Test: `packages/db/src/seed.test.ts`

**Interfaces:**
- Consumes: Task 1 schemas and `STORES`; Task 4 `suggestLooks`; Task 3 `filterCandidates`; Task 6 queries.
- Produces: `SAMPLE_BRANDS: string[]` (eight invented names) in `sample-brands.ts`, exported from `@stilindex/db` and imported by the script; `seedIfEmpty(db: Db, opts?: { catalogPath?: string }): { products: number; profileCreated: boolean }` — inserts the sample rows when the table has no sample rows, creates `DEFAULT_PROFILE` when there are no profiles; safe to call on every start.

The script is deterministic (no randomness, no dates other than the fixed `2026-12-05T00:00:00.000Z`) and composes products from small tables: eight invented brand names, garment types per category, colours, fits, style tags and a price band per garment type. Rules the output must satisfy:

- 84 to 120 products; at least 10 per category; at least 8 per store; all seven stores present; department `men` or `all`.
- `id` is `<storeId>:sample-<n>`; `source` is `sample`; `imageUrl` is `sample:<garment-type>:<hex colour>`; `productUrl` is the store's `homeUrl`; `storeLogo` is the store's monogram path.
- At least six garments are sold in two or three stores under the same brand and title at different prices, half of them sharing a GTIN, so the matrix shows `same` offers.
- About one in five has an `originalPriceSEK` above its price, with `discountPercent` from `discountPercent()`.
- It deliberately contains off-profile items: at least two skinny jeans, two band tees, two logo pieces and several non-palette colours.

- [ ] **Step 1: Write the failing test**

```ts
const catalog: ProductItem[] = JSON.parse(readFileSync(resolve(resolveDataDir(), 'sample-catalog.json'), 'utf8'));
it('is valid, labelled sample data', () => {
  expect(catalog.length).toBeGreaterThanOrEqual(84);
  for (const p of catalog) {
    ProductItemSchema.parse(p);
    expect(p.source).toBe('sample');
    expect(p.imageUrl.startsWith('sample:')).toBe(true);
    expect(p.productUrl).toBe(STORES[p.storeId].homeUrl);
    expect(SAMPLE_BRANDS).toContain(p.brand);
  }
  expect(new Set(catalog.map((p) => p.id)).size).toBe(catalog.length);
});
it('covers every category and store', () => {
  for (const c of CATEGORIES) expect(catalog.filter((p) => p.category === c).length).toBeGreaterThanOrEqual(10);
  for (const s of STORE_IDS) expect(catalog.filter((p) => p.storeId === s).length).toBeGreaterThanOrEqual(8);
});
it('contains cross-store duplicates and off-profile items', () => {
  const groups = Map.groupBy(catalog, (p) => normalizeTitle(p.brand, p.title));
  expect([...groups.values()].filter((g) => new Set(g.map((p) => p.storeId)).size >= 2).length).toBeGreaterThanOrEqual(6);
  const profile = { ...DEFAULT_PROFILE, id: 'p' };
  expect(filterCandidates(catalog, profile).length).toBeLessThan(catalog.length - 5);
});
it('yields at least six in-budget looks for the default profile, some mixing stores', () => {
  const profile = { ...DEFAULT_PROFILE, id: 'p' };
  const looks = suggestLooks({ candidates: filterCandidates(catalog, profile), profile, limit: 8 });
  expect(looks.length).toBeGreaterThanOrEqual(6);
  expect(looks.every((l) => l.budget.status === 'within')).toBe(true);
  expect(looks.some((l) => new Set(Object.values(l.pieces).map((x) => (x.item as ProductItem).storeId)).size >= 2)).toBe(true);
});
it('seeds once', () => {
  const db = openDb(':memory:');
  expect(seedIfEmpty(db)).toEqual({ products: catalog.length, profileCreated: true });
  expect(seedIfEmpty(db)).toEqual({ products: 0, profileCreated: false });
  expect(activeCatalog(db)).toHaveLength(catalog.length);
  expect(getActiveProfile(db)?.name).toBe('Dark streetwear');
});
```

- [ ] **Step 2: Run and see it fail** — `pnpm vitest run packages/db/src/seed.test.ts`, expected FAIL (no catalog file).
- [ ] **Step 3: Write the script, run `pnpm samples`, implement `seed.ts`**
- [ ] **Step 4: Run tests** — `pnpm vitest run`, expected PASS. Run `pnpm samples` twice and confirm `git diff --stat data/sample-catalog.json` is empty the second time.
- [ ] **Step 5: Commit** — `feat: generate the sample catalog`, `feat(db): seed samples and the default profile`.

---

### Task 8: Web app shell and feed

**Files:**
- Create: `apps/web` via `pnpm create next-app@16.5.0` (TypeScript, Tailwind, App Router, ESLint, no `src` directory, alias `@/*`), then shadcn/ui initialised with `button dialog sheet input label select slider badge`
- Create: `apps/web/lib/server/context.ts`, `apps/web/lib/pieces.ts`
- Create: `apps/web/components/shell/Header.tsx`, `CatalogBadge.tsx`; `components/product/ProductImage.tsx`, `StoreBadge.tsx`, `Price.tsx`; `components/look/LookCard.tsx`, `BudgetChip.tsx`, `EmptyFeed.tsx`
- Create: `apps/web/public/monograms/<storeId>.svg` for the seven stores (two-letter monograms, drawn)
- Modify: `apps/web/app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `next.config.ts`, `apps/web/package.json`
- Test: `apps/web/lib/pieces.test.ts`, `apps/web/lib/server/context.test.ts`

**Interfaces:**
- Consumes: `@stilindex/core` engine, `@stilindex/db` queries and `seedIfEmpty`.
- Produces: `type Context = { db: Db; profile: StyleProfile; mode: 'sample' | 'live'; catalog: ProductItem[]; candidates: ProductItem[]; owned: OwnedItem[] }` and `getContext(): Context` — one `Db` per process, seeded on first use; `candidates` is `filterCandidates(catalog, profile)`.
- Produces: `PIECE_ID = /^(owned|zalando|boozt|lindex|ginatricot|carlings|kappahl|hm):[A-Za-z0-9_-]{1,80}$/`; `encodePieces(ids: string[]): string`; `decodePieces(param: string | string[] | undefined): string[]` — splits on commas, trims, drops anything not matching `PIECE_ID`, removes duplicates, keeps the first five.
- Produces components: `<ProductImage item size />` (renders drawn art for `sample:` URLs, a lazy `<img referrerPolicy="no-referrer">` otherwise, always on a light tile), `<StoreBadge storeId />`, `<Price priceSEK originalPriceSEK />`, `<BudgetChip budget />`, `<LookCard look />`.

Design tokens in `globals.css` as CSS custom properties with `color-scheme: dark`: background `#0A0A0C`, card `#141418`, border `#26262C`, text `#EDEDF0`, muted `#9A9AA5`, accent `#34D399`, warning `#F59E0B`. Prices use the monospace font variable. `next.config.ts` sets `transpilePackages`. `dev` and `start` scripts pass `-H 127.0.0.1`. React and React DOM are pinned per Global Constraints.

Motion: cards fade and rise a few pixels on mount over 150–200 ms, and nothing animates when the user asks for reduced motion.

Budget chip copy: `Within budget`, `<n> kr under minimum`, `<n> kr over`. A look card shows the title, the total, the chip, one tile per piece with its store badge and price, a SAMPLE tag when the piece is a sample, and a link to `/look?pieces=<encoded ids>`.

Empty feed: when `suggestLooks` returns nothing, `EmptyFeed` uses `slotCounts(candidates)` to say which required slot has no candidates ("No footwear matches your profile") or, when every slot has some, that nothing fits the budget range, and suggests loosening exclusions or the budget.

- [ ] **Step 1: Retrieve guides** — `dark-mode`, `color`, `accessibility`, `optimize-image-priority`. Read `node_modules/next/dist/docs/` pages for project structure, server components and `next.config`.

- [ ] **Step 2: Write the failing tests**

```ts
// pieces.test.ts
it('round-trips ids', () => expect(decodePieces(encodePieces(['zalando:a1', 'owned:9f-2']))).toEqual(['zalando:a1', 'owned:9f-2']));
it('drops junk, duplicates and extras', () => {
  expect(decodePieces('zalando:a,zalando:a,evil:<script>,,../etc,hm:b')).toEqual(['zalando:a', 'hm:b']);
  expect(decodePieces('hm:1,hm:2,hm:3,hm:4,hm:5,hm:6')).toHaveLength(5);
  expect(decodePieces(undefined)).toEqual([]);
  expect(decodePieces(['hm:1', 'hm:2'])).toEqual(['hm:1']);
});

// context.test.ts — STILINDEX_DATA_DIR points at a temp directory holding a copy of sample-catalog.json
it('seeds on first use and returns the sample catalog with filtered candidates', () => {
  const ctx = getContext();
  expect(ctx.mode).toBe('sample');
  expect(ctx.profile.name).toBe('Dark streetwear');
  expect(ctx.candidates.length).toBeGreaterThan(0);
  expect(ctx.candidates.length).toBeLessThan(ctx.catalog.length);
  expect(getContext().db).toBe(ctx.db);
});
```

- [ ] **Step 3: Run and see them fail** — `pnpm vitest run apps/web`, expected FAIL.
- [ ] **Step 4: Scaffold the app, implement the helpers, tokens, shell, components and the feed page**
- [ ] **Step 5: Run tests, typecheck, lint, build** — `pnpm vitest run && pnpm typecheck && pnpm lint && pnpm --filter @stilindex/web build`, expected PASS.
- [ ] **Step 6: Verify in a browser** — start `pnpm dev`, open `http://127.0.0.1:3000`. Expected: dark page, header reading `Catalog: SAMPLE`, at least six look cards, each with a total in monospace, a `Within budget` chip and SAMPLE tags; no console errors. Temporarily set the active profile's maximum budget to 100 in the database and confirm the empty state names the budget; restore it.
- [ ] **Step 7: Commit** — `chore(web): scaffold the Next.js app`, `feat(web): add dark design tokens and shell`, `feat(web): add piece id codec`, `feat(web): add server context with seeding`, `feat(web): render suggested looks with budget chips`, `feat(web): explain an empty feed`.

---

### Task 9: Product cards and the browse page

**Files:**
- Create: `apps/web/components/product/ProductCard.tsx`, `ProductRow.tsx`, `BrowseFilters.tsx`; `apps/web/lib/browse.ts`; `apps/web/app/browse/page.tsx`
- Modify: `apps/web/components/shell/Header.tsx` (navigation: Looks, Browse)
- Test: `apps/web/lib/browse.test.ts`

**Interfaces:**
- Produces: `BrowseQuerySchema` (Zod) for the search parameters `store` (a `StoreId`, optional), `max` (integer 0–1 000 000, optional), `fit` (`'profile' | 'all'`, default `all`); `parseBrowseQuery(params: Record<string, string | string[] | undefined>): BrowseQuery` — invalid values fall back to defaults, never throw.
- Produces: `browseRows(catalog: ProductItem[], profile: StyleProfile, q: BrowseQuery): { category: Category; items: ProductItem[] }[]` — one row per category in `CATEGORIES` order, empty rows omitted, items sorted by `scoreItem` descending then price ascending, at most 24 per row; `fit: 'profile'` applies `filterCandidates` first.
- Produces: `<ProductCard item />` — light image tile, brand in bold capitals, title, first colour tag, `<Price>`, `<StoreBadge>`, SAMPLE tag when sample, "Go to Store ↗" (`target="_blank" rel="noopener noreferrer"`), and an "Add to look" slot filled in Task 12.
- Produces: `<ProductRow category items />` — a horizontally scrolling, scroll-snapping list with previous and next buttons that scroll by one viewport of cards and are disabled at the ends.

`Price` shows a reduced price as the old price struck through followed by the new price in the accent colour, plus `−<n>%`.

- [ ] **Step 1: Retrieve guides** — `css-layout`, `responsive-design`, `form-factor-adaptation`.

- [ ] **Step 2: Write the failing test**

```ts
it('falls back to defaults on bad input', () => {
  expect(parseBrowseQuery({ store: 'amazon', max: '-5', fit: 'x' })).toEqual({ fit: 'all' });
  expect(parseBrowseQuery({ store: 'hm', max: '500', fit: 'profile' })).toEqual({ store: 'hm', max: 500, fit: 'profile' });
  expect(parseBrowseQuery({ store: ['hm', 'boozt'], max: 'abc' })).toEqual({ fit: 'all' });
});
it('groups by category in order and omits empty rows', () => {
  const rows = browseRows([makeProduct({ id: 'f', category: 'footwear' }), makeProduct({ id: 't', category: 'top' })], profile, { fit: 'all' });
  expect(rows.map((r) => r.category)).toEqual(['top', 'footwear']);
});
it('filters by store and price and can apply the profile', () => {
  const items = [
    makeProduct({ id: 'a', storeId: 'hm', category: 'bottom', title: 'Wide jeans', priceSEK: 400 }),
    makeProduct({ id: 'b', storeId: 'hm', category: 'bottom', title: 'Skinny jeans', priceSEK: 300 }),
    makeProduct({ id: 'c', storeId: 'boozt', category: 'bottom', title: 'Cargo', priceSEK: 200 }),
  ];
  expect(browseRows(items, profile, { fit: 'all', store: 'hm', max: 350 })[0].items.map((i) => i.id)).toEqual(['b']);
  expect(browseRows(items, profile, { fit: 'profile', store: 'hm' })[0].items.map((i) => i.id)).toEqual(['a']);
});
it('caps a row at 24 items', () =>
  expect(browseRows(Array.from({ length: 40 }, (_, i) => makeProduct({ id: `t${i}`, category: 'top' })), profile, { fit: 'all' })[0].items).toHaveLength(24));
```

- [ ] **Step 3: Run and see it fail** — `pnpm vitest run apps/web/lib/browse.test.ts`, expected FAIL.
- [ ] **Step 4: Implement `browse.ts`, the components and the page**
- [ ] **Step 5: Run tests, typecheck, lint** — expected PASS.
- [ ] **Step 6: Verify in a browser** — `/browse` shows five rows; arrows scroll and disable at the ends; the keyboard can reach every card and both arrows; reduced items show struck-through and accent prices; the store filter and "match my profile" toggle change the rows through the URL; at 375 px wide nothing scrolls the page sideways.
- [ ] **Step 7: Commit** — `feat(web): add browse query parsing and row building`, `feat(web): add product card`, `feat(web): add scrollable product rows`, `feat(web): add browse page with filters`.

---

### Task 10: Profile panel and profile API

**Files:**
- Create: `apps/web/lib/server/http.ts`; `apps/web/app/api/profiles/route.ts`, `app/api/profiles/[id]/route.ts`, `app/api/profiles/[id]/activate/route.ts`
- Create: `apps/web/components/profile/ProfilePanel.tsx`, `ProfileForm.tsx`, `TagInput.tsx`, `ProfileSwitcher.tsx`
- Modify: `apps/web/app/layout.tsx` (panel as a sidebar from 1024 px, a sheet below)
- Test: `apps/web/app/api/profiles/profiles.test.ts`

**Interfaces:**
- Produces: `jsonError(status: number, code: string, message: string): Response`; `parseBody<T>(req: Request, schema: ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; response: Response }>` — malformed JSON and schema failures both give status 400 with code `invalid_input` and the first issue's path and message.
- Produces routes: `POST /api/profiles` (201 with the profile), `PUT /api/profiles/[id]` (200, or 404 `not_found`), `DELETE /api/profiles/[id]` (204, 404, or 409 `last_profile`), `POST /api/profiles/[id]/activate` (204 or 404). Bodies are `StyleProfileInputSchema`.

The form covers every `StyleProfileInput` field: name, department, age, height, weight, proportions, trouser cuts and top fits (multi-select from `FIT_VOCAB`), style tags and palette (multi-select from the vocabularies, plus free entry for style tags), exclusions (free entry, one phrase each) and the two budget fields. Under the exclusions field it states: "Exclusions match product text. They cannot see the garment." Validation messages appear after the user leaves a field and on submit, tied to their inputs. Saving refreshes the current route so the feed recomputes.

- [ ] **Step 1: Retrieve guides** — `forms`, `validate-input-after-interaction`, `accessible-error-announcement`, `dialog`.

- [ ] **Step 2: Write the failing test** (handlers imported and called with `Request` objects; `STILINDEX_DATA_DIR` set to a temp directory; `req(method, body?)` is a test-local helper building a JSON `Request`)

```ts
const post = (body: unknown) => POST(new Request('http://x/api/profiles', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));
it('creates a valid profile', async () => {
  const res = await post({ ...DEFAULT_PROFILE, name: 'Second' });
  expect(res.status).toBe(201);
  expect((await res.json()).name).toBe('Second');
});
it.each([
  ['minimum above maximum', { ...DEFAULT_PROFILE, budgetMinSEK: 5000, budgetMaxSEK: 1000 }],
  ['a text budget', { ...DEFAULT_PROFILE, budgetMaxSEK: 'lots' }],
  ['a negative budget', { ...DEFAULT_PROFILE, budgetMinSEK: -1 }],
  ['a missing name', { ...DEFAULT_PROFILE, name: '' }],
  ['malformed JSON', '{not json'],
])('rejects %s with 400 invalid_input', async (_label, body) => {
  const res = await post(body);
  expect(res.status).toBe(400);
  expect((await res.json()).error.code).toBe('invalid_input');
});
it('answers 404 for an unknown profile and 409 when deleting the last one', async () => {
  expect((await PUT(req('PUT', DEFAULT_PROFILE), { params: Promise.resolve({ id: 'nope' }) })).status).toBe(404);
  const only = getContext().profile;
  for (const p of listProfiles(getContext().db)) if (p.id !== only.id) deleteProfile(getContext().db, p.id);
  const res = await DELETE(req('DELETE'), { params: Promise.resolve({ id: only.id }) });
  expect(res.status).toBe(409);
  expect((await res.json()).error.code).toBe('last_profile');
});
```

- [ ] **Step 3: Run and see it fail** — expected FAIL.
- [ ] **Step 4: Implement `http.ts`, the routes and the profile components**
- [ ] **Step 5: Run tests, typecheck, lint** — expected PASS.
- [ ] **Step 6: Verify in a browser** — raise the maximum budget and save: the feed changes. Add the exclusion `wide jeans`: looks with wide jeans disappear. Enter a minimum above the maximum: an inline message appears and nothing is saved. Create a second profile, switch to it, delete it. At 375 px the panel opens as a sheet, traps focus and closes on Escape.
- [ ] **Step 7: Commit** — `feat(web): add request validation helpers`, `feat(web): add profile API routes`, `feat(web): add profile form and panel`, `feat(web): switch and delete profiles`.

---

### Task 11: Look detail, store matrix and swap

**Files:**
- Create: `apps/web/lib/server/looks.ts`; `apps/web/app/look/page.tsx`; `apps/web/app/api/swap/route.ts`
- Create: `apps/web/components/look/OfferMatrix.tsx`, `SwapDialog.tsx`, `LookHeader.tsx`
- Test: `apps/web/lib/server/looks.test.ts`, `apps/web/app/api/swap/swap.test.ts`

**Interfaces:**
- Consumes: `decodePieces`, `getContext`, `buildLook`, `attachOffers`, `swapCandidates`.
- Produces: `resolveLook(ids: string[], ctx: Pick<Context, 'catalog' | 'owned' | 'profile'>): { look: OutfitLook | null; missing: string[] }` — looks ids up among active-catalog products and owned items; an id not found goes to `missing`; two ids of the same category keep the first and report the second in `missing`; `look` is `null` only when nothing resolved; offers attached; origin `built`.
- Produces route: `GET /api/swap?pieces=<ids>&slot=<category>` → `{ candidates: ProductItem[] }`; 400 `invalid_input` for a bad slot, 404 `not_found` when no piece resolves.

The matrix is a real table: one row per piece, one column per store in `STORE_IDS` order, row and column headers marked as such. A cell shows the price, a stock word (`listed` for crawled products without a detail read, `in stock`, `sold out`, or `sample`), `same` or `similar`, and a link to the store; an empty cell shows a dash. The piece's own store cell is highlighted, and the cheapest cell in each row carries a "lowest" mark. Missing ids are listed above the table as "no longer listed". Below 768 px the table scrolls horizontally inside its own container with the first column fixed.

Swap opens a dialog listing the candidates as product cards; choosing one navigates to the same page with that id replacing the old one in `pieces`.

- [ ] **Step 1: Retrieve guides** — `responsive-table`, `dialog`, `light-dismiss-a-dialog`.

- [ ] **Step 2: Write the failing tests**

```ts
// looks.test.ts — top, bottom, boots are makeProduct fixtures of those categories; ownedBoots is makeOwned({ category: 'footwear' })
const ctx = { catalog: [top, bottom, boots], owned: [ownedBoots], profile };
it('builds a look from known ids and reports the rest as missing', () => {
  const r = resolveLook([top.id, 'zalando:gone', bottom.id], ctx);
  expect(Object.keys(r.look!.pieces).sort()).toEqual(['bottom', 'top']);
  expect(r.missing).toEqual(['zalando:gone']);
  expect(r.look!.origin).toBe('built');
});
it('keeps the first piece when two share a slot', () => {
  const r = resolveLook([boots.id, ownedBoots.id], ctx);
  expect(r.look!.pieces.footwear?.item.id).toBe(boots.id);
  expect(r.missing).toEqual([ownedBoots.id]);
});
it('resolves owned pieces at 0 kr', () => expect(resolveLook([ownedBoots.id], ctx).look!.totalSEK).toBe(0));
it('returns a null look when nothing resolves', () => expect(resolveLook(['hm:x'], ctx)).toEqual({ look: null, missing: ['hm:x'] }));
it('handles no ids', () => expect(resolveLook([], ctx)).toEqual({ look: null, missing: [] }));

// swap.test.ts
it('rejects an unknown slot', async () =>
  expect((await GET(new Request('http://x/api/swap?pieces=hm:1&slot=hat'))).status).toBe(400));
it('answers 404 when no piece exists', async () =>
  expect((await GET(new Request('http://x/api/swap?pieces=hm:nope&slot=top'))).status).toBe(404));
it('returns candidates for a seeded look', async () => {
  const [look] = suggestLooks({ candidates: getContext().candidates, profile: getContext().profile, limit: 1 });
  const ids = Object.values(look.pieces).map((p) => p.item.id);
  const res = await GET(new Request(`http://x/api/swap?pieces=${encodePieces(ids)}&slot=bottom`));
  const { candidates } = await res.json();
  expect(res.status).toBe(200);
  expect(candidates.every((c: ProductItem) => c.category === 'bottom' && !ids.includes(c.id))).toBe(true);
});
```

- [ ] **Step 3: Run and see them fail** — expected FAIL.
- [ ] **Step 4: Implement `looks.ts`, the route, the page and the components**
- [ ] **Step 5: Run tests, typecheck, lint** — expected PASS.
- [ ] **Step 6: Verify in a browser** — open a look from the feed: the matrix shows seven store columns, `same` offers for the duplicated sample garments, a "lowest" mark per row and `sample` in every cell. Swap the bottom: the URL changes, the total and chip update, the other pieces stay. Reload: the swapped look is still there. Open `/look?pieces=zalando:gone,<a real id>`: one row plus a "no longer listed" note. Open `/look?pieces=%3Cscript%3E`: a plain "This look is empty" state.
- [ ] **Step 7: Commit** — `feat(web): resolve looks from piece ids`, `feat(web): add swap candidates route`, `feat(web): add look page with store matrix`, `feat(web): swap a piece from the look page`.

---

### Task 12: Look builder

**Files:**
- Create: `apps/web/lib/builder.ts`; `apps/web/app/api/looks/complete/route.ts`
- Create: `apps/web/components/builder/BuilderProvider.tsx`, `BuilderTray.tsx`, `AddToLookButton.tsx`, `BudgetMeter.tsx`
- Modify: `apps/web/app/layout.tsx` (provider and tray), `components/product/ProductCard.tsx` (the Add to look slot), `components/look/LookHeader.tsx` ("Edit in builder")
- Test: `apps/web/lib/builder.test.ts`, `apps/web/app/api/looks/complete/complete.test.ts`

**Interfaces:**
- Produces: `type BuilderSlot = { id: string; priceSEK: number; label: string; storeName: string | null; locked: boolean }`; `type BuilderState = { slots: Partial<Record<Category, BuilderSlot>> }`; `type BuilderAction = { type: 'add'; category: Category; slot: BuilderSlot } | { type: 'remove'; category: Category } | { type: 'toggleLock'; category: Category } | { type: 'replace'; slots: BuilderState['slots'] } | { type: 'clear' }`; `builderReducer(state: BuilderState, action: BuilderAction): BuilderState`; `builderTotal(state: BuilderState): number`; `loadBuilder(storage: Pick<Storage, 'getItem'> | null): BuilderState` and `saveBuilder(storage, state)` under the key `stilindex.builder.v1`, both tolerant of a missing or throwing storage and of corrupt JSON.
- Produces route: `POST /api/looks/complete` with body `{ pieceIds: string[] (max 5, each matching PIECE_ID), lockedIds: string[] }` → 200 `{ ok: true, pieceIds: string[], look: OutfitLook }` or 200 `{ ok: false, reason: 'no-candidates', slot } | { ok: false, reason: 'over-budget' }`; 400 on invalid input. Every piece in `lockedIds`, and every owned piece, is locked; unlocked pieces may be replaced.

Adding a product puts it in its category's slot, replacing what was there, and locks it (the user chose it). The tray stays at the bottom of every page: one cell per category with the piece's label, store and price or an empty state; the running total; `<BudgetMeter>` showing the total against the profile's range with the same wording as `BudgetChip`; "Complete the look"; "Open" (to `/look?pieces=…`); "Clear". A failed completion shows its reason in the tray ("No footwear matches your profile", "Your locked pieces already exceed the budget"). The tray is collapsible and its collapsed state is remembered in `localStorage`.

- [ ] **Step 1: Retrieve guides** — `progress`, `accessibility`.

- [ ] **Step 2: Write the failing tests**

```ts
// builder.test.ts
const slot = (id: string, priceSEK: number): BuilderSlot => ({ id, priceSEK, label: id, storeName: 'H&M', locked: true });
it('adds, replaces within a category, removes and clears', () => {
  let s = builderReducer({ slots: {} }, { type: 'add', category: 'top', slot: slot('hm:1', 299) });
  s = builderReducer(s, { type: 'add', category: 'bottom', slot: slot('zalando:2', 899) });
  expect(builderTotal(s)).toBe(1198);
  s = builderReducer(s, { type: 'add', category: 'top', slot: slot('boozt:3', 199) });
  expect(s.slots.top?.id).toBe('boozt:3');
  s = builderReducer(s, { type: 'toggleLock', category: 'top' });
  expect(s.slots.top?.locked).toBe(false);
  expect(builderReducer(s, { type: 'remove', category: 'top' }).slots.top).toBeUndefined();
  expect(builderReducer(s, { type: 'clear' })).toEqual({ slots: {} });
});
it('does not mutate the previous state', () => {
  const before = { slots: {} };
  builderReducer(before, { type: 'add', category: 'top', slot: slot('hm:1', 1) });
  expect(before).toEqual({ slots: {} });
});
it('survives missing, throwing and corrupt storage', () => {
  expect(loadBuilder(null)).toEqual({ slots: {} });
  expect(loadBuilder({ getItem: () => { throw new Error('denied'); } })).toEqual({ slots: {} });
  expect(loadBuilder({ getItem: () => '{broken' })).toEqual({ slots: {} });
  expect(loadBuilder({ getItem: () => '{"slots":{"hat":{"id":1}}}' })).toEqual({ slots: {} });
});

// complete.test.ts
const post = (body: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }));
it('keeps locked pieces and fills the rest within the maximum', async () => {
  const top = getContext().candidates.find((p) => p.category === 'top')!;
  const data = await (await post({ pieceIds: [top.id], lockedIds: [top.id] })).json();
  expect(data.ok).toBe(true);
  expect(data.pieceIds).toContain(top.id);
  expect(data.look.totalSEK).toBeLessThanOrEqual(getContext().profile.budgetMaxSEK);
});
it('rejects junk ids and too many ids', async () => {
  expect((await post({ pieceIds: ['<script>'], lockedIds: [] })).status).toBe(400);
  expect((await post({ pieceIds: Array(6).fill('hm:1'), lockedIds: [] })).status).toBe(400);
});
it('reports over-budget when locked pieces exceed the maximum', async () => {
  // setBudget is a test-local helper that updates the active profile's range through updateProfile
  setBudget(0, 100);
  const ids = (['top', 'bottom', 'footwear'] as const).map((c) => getContext().catalog.find((p) => p.category === c)!.id);
  expect(await (await post({ pieceIds: ids, lockedIds: ids })).json()).toEqual({ ok: false, reason: 'over-budget' });
});
```

- [ ] **Step 3: Run and see them fail** — expected FAIL.
- [ ] **Step 4: Implement `builder.ts`, the route, the provider, tray, button and meter**
- [ ] **Step 5: Run tests, typecheck, lint** — expected PASS.
- [ ] **Step 6: Verify in a browser** — on `/browse` add an H&M top and a Zalando bottom: the tray shows both stores and a running total with the meter under the minimum. "Complete the look" fills shoes, the meter turns to within budget, the two chosen pieces are unchanged. Add an expensive piece by hand until over: the meter reads "<n> kr over" and nothing is blocked. "Open" shows the mixed-store look and matrix. Reload: the tray keeps its pieces. From a look page, "Edit in builder" loads that look into the tray.
- [ ] **Step 7: Commit** — `feat(web): add look builder state`, `feat(web): add look completion route`, `feat(web): add builder tray with budget meter`, `feat(web): add products to the look from cards`, `feat(web): edit an existing look in the builder`.

---

### Task 13: Owned items

**Files:**
- Create: `apps/web/lib/server/owned-files.ts`; `apps/web/app/api/owned/route.ts`, `app/api/owned/[id]/route.ts`, `app/api/owned/[id]/image/route.ts`
- Create: `apps/web/components/builder/OwnedPanel.tsx`, `OwnedForm.tsx`
- Modify: `apps/web/components/builder/BuilderTray.tsx` (panel entry), `components/product/ProductImage.tsx` (owned images), `.gitignore` (`data/owned/`)
- Test: `apps/web/app/api/owned/owned.test.ts`

**Interfaces:**
- Produces: `OWNED_MAX_BYTES = 8 * 1024 * 1024`; `sniffImageType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null` (from the leading bytes, not the declared type or name); `saveOwnedImage(bytes: Uint8Array, type): string` returning a relative path `owned/<uuid>.<ext>` under the data directory; `ownedImagePath(item: OwnedItem): string` which refuses any path that resolves outside `<dataDir>/owned`.
- Produces routes: `POST /api/owned` (multipart: `title` 1–60 characters, `category`, `color` from `COLOR_VOCAB`, optional `fit` from `FIT_VOCAB`, `image`) → 201 with the `OwnedItem` (id `owned:<uuid>`); 400 `invalid_input`, 413 `too_large`, 415 `unsupported_type`. `GET /api/owned` → `{ items }`. `DELETE /api/owned/[id]` → 204 or 404, also deleting the file. `GET /api/owned/[id]/image` → the bytes with the sniffed content type and `X-Content-Type-Options: nosniff`, or 404.

The panel lists owned items as small cards marked "owned · 0 kr" with "Add to look" and "Remove", and a form to add one. The panel states: "Photos of your clothes stay in this folder on your machine."

- [ ] **Step 1: Retrieve guides** — `forms`.

- [ ] **Step 2: Write the failing test**

```ts
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const form = (file: File, fields: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ title: 'Black boots', category: 'footwear', color: 'black', ...fields })) f.set(k, v);
  f.set('image', file);
  return POST(new Request('http://x/api/owned', { method: 'POST', body: f }));
};
it('stores an image under a generated name and serves it back', async () => {
  const res = await form(new File([PNG], '../../../etc/passwd.png', { type: 'image/png' }));
  const item = await res.json();
  expect(res.status).toBe(201);
  expect(item.id).toMatch(/^owned:[0-9a-f-]{36}$/);
  expect(item.imagePath).toMatch(/^owned\/[0-9a-f-]{36}\.png$/);
  const img = await IMAGE(new Request('http://x'), { params: Promise.resolve({ id: item.id }) });
  expect(img.headers.get('content-type')).toBe('image/png');
  expect(img.headers.get('x-content-type-options')).toBe('nosniff');
});
it('rejects a file that is not an image, whatever it claims', async () => {
  const res = await form(new File(['<script>alert(1)</script>'], 'x.png', { type: 'image/png' }));
  expect(res.status).toBe(415);
  expect((await res.json()).error.code).toBe('unsupported_type');
});
it('rejects an oversized file', async () =>
  expect((await form(new File([new Uint8Array(OWNED_MAX_BYTES + 1)], 'big.png', { type: 'image/png' }))).status).toBe(413));
it('rejects bad fields', async () => {
  expect((await form(new File([PNG], 'a.png'), { category: 'hat' })).status).toBe(400);
  expect((await form(new File([PNG], 'a.png'), { title: '' })).status).toBe(400);
  expect((await form(new File([PNG], 'a.png'), { color: 'rainbow' })).status).toBe(400);
});
it('deletes the row and the file', async () => {
  const item = await (await form(new File([PNG], 'a.png'))).json();
  expect((await DELETE(new Request('http://x'), { params: Promise.resolve({ id: item.id }) })).status).toBe(204);
  expect(existsSync(resolve(resolveDataDir(), item.imagePath))).toBe(false);
  expect((await DELETE(new Request('http://x'), { params: Promise.resolve({ id: item.id }) })).status).toBe(404);
});
it('refuses an image path outside the owned directory', () =>
  expect(() => ownedImagePath({ ...makeOwned(), imagePath: '../stilindex.db' })).toThrow());
```

- [ ] **Step 3: Run and see it fail** — expected FAIL.
- [ ] **Step 4: Implement the file helpers, routes and panel; wire owned pieces into the tray and `ProductImage`**
- [ ] **Step 5: Run tests, typecheck, lint** — expected PASS.
- [ ] **Step 6: Verify in a browser** — add an owned pair of boots with a photo, add it to the look, complete the look: the footwear slot keeps the owned boots at 0 kr, the total covers only the bought pieces, and the look page shows the owned row without store cells. Remove the item: it leaves the panel.
- [ ] **Step 7: Commit** — `feat(web): store owned garment photos safely`, `feat(web): add owned items API`, `feat(web): add owned items panel`, `feat(web): use owned items in looks`.

---

### Task 14: Final verification of plan A

**Files:**
- Modify: only what the checks below show to be wrong.

- [ ] **Step 1: Full automated pass**

Run: `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm vitest run && pnpm --filter @stilindex/web build`
Expected: every command exits 0.

- [ ] **Step 2: Fresh-start pass**

Delete `data/stilindex.db*` and `data/owned/`, run `pnpm dev`, open `http://127.0.0.1:3000`.
Expected: the app opens on sample looks with no further setup; `curl -sI http://<LAN address>:3000` is refused.

- [ ] **Step 3: Walk every Review Focus item in the browser**

1. Add exclusions until a required slot is empty: the feed names the slot.
2. Type `abc`, `-5` and a minimum above the maximum into the budget fields: each is rejected inline.
3. Open a look link with a removed id and one with junk: both render.
4. Confirm prices everywhere read like `1 299 kr`, in monospace.
5. Upload a text file renamed `.png` as an owned item: it is refused with a clear message.

- [ ] **Step 4: Accessibility and layout pass**

Keyboard only: reach and operate the header, profile panel, product rows, tray, swap dialog. Check 375 px, 768 px and 1440 px widths: no horizontal page scroll. With reduced motion requested, no decorative animation plays. No console errors or failed requests on any page.

- [ ] **Step 5: Cross-check against Modern Web Guidance**

Re-read the retrieved guides for dialog, forms, responsive table and dark mode against the code; fix any departure.

- [ ] **Step 6: Commit any fixes**, one per concern, then report what was verified and what was not.
