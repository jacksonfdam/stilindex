# STILINDEX Plan B — Crawl Worker, Runners, Retailer Modules and Crawl Panel

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The user can ask the app to crawl a store, watch it progress or fail with a reason, and then shop real products; a look's sizes and stock can be checked on request.

**Architecture:** The web app writes crawl jobs into the shared SQLite file. A separate worker process claims a job, drives one of four browser backends through a small runner layer, turns pages into validated `ProductItem`s with a per-store parser, and writes them back. Every honesty rule (robots, allowlist, pacing, block detection, no stealth) lives in the shared crawl loop, not in the parsers.

**Tech Stack:** TypeScript on Node.js 22.13+, `node:sqlite`, `cheerio`, `tsx`, `agent-browser` (npm), Obscura (optional binary), Cloudflare Browser Run (REST), `browser-use` (Python, through `uv`), Next.js 16.5.

**Spec:** `docs/superpowers/specs/2026-12-05-stilindex-design.md`

Plan B of four. It builds on plan A (`docs/superpowers/plans/2026-12-05-stilindex-a-foundation-and-web.md`), whose packages, helpers and conventions it reuses.

## What reconnaissance found (2026-12-05)

One listing page of each store was to be inspected in a browser before writing this plan.

- **H&M, Kappahl, Gina Tricot loaded normally** and their page structure is recorded in the tasks below.
- **Zalando, Boozt, Carlings and Lindex could not be opened.** The browser refused them with "blocked by your organization's policy". That is a policy on this machine, not a store's bot protection, and it was not worked around.

Consequences, which change the store levels in spec section 6:

| Store | Spec level | Level in this plan | Why |
|---|---|---|---|
| H&M | generic | **store-specific parser** | structure inspected |
| Kappahl | generic | **store-specific parser** | structure inspected |
| Gina Tricot | generic | **store-specific parser** | structure inspected |
| Zalando | full | generic parser, `uninspected` | could not be opened here |
| Boozt | full | generic parser, `uninspected` | could not be opened here |
| Carlings | full | generic parser, `uninspected` | could not be opened here |
| Lindex | generic | generic parser, `uninspected` | could not be opened here |

The generic parser does not guess URLs: it finds a store's category pages from the links on its entry page and reads products from structured data. An `uninspected` store is labelled as such in the crawl panel. Nothing in this plan requests those four hosts from this development environment; the user verifies them by running a crawl.

## Global Constraints

- Everything from plan A's Global Constraints still applies (English only, microcommits with explicit paths and no assistant attribution, work on `main`, SEK, dark only, loopback only, route handlers validate with shared schemas and answer `{ "error": { "code", "message" } }`).
- **No stealth, ever.** No stealth flag, stealth build, fingerprint spoofing, proxy rotation or CAPTCHA handling in any runner. A unit test asserts no runner command line or request body contains a stealth option.
- **Tests never touch the network or spawn a browser.** HTTP (`fetch`) and process execution are passed in as dependencies and faked in tests. Fixtures are small hand-written HTML files with invented products that mirror a store's structure; captured retailer pages are never committed.
- Child processes are started with `execFile`-style argument arrays, never through a shell, with a timeout and an output cap.
- Only `https` URLs on a store's own hosts (`STORES[storeId].hosts`) may be requested or stored as a product link. Product images must be `https`.
- From this development environment, live requests go only to H&M, Kappahl and Gina Tricot, and only a few pages each. Zalando, Boozt, Carlings and Lindex are never requested here.
- Secrets come from the environment (`.env`, git-ignored) and are never logged, echoed, stored in the database or committed. `.env.example` lists the variable names with empty values.
- Nothing is downloaded without asking the user first. The live check uses the Chrome already installed on this machine through `AGENT_BROWSER_EXECUTABLE_PATH`.
- A `GET` route handler must read something from the request (for example `req.url`), or Next.js may prerender it at build time and serve a stale answer.
- Server components read through `loadContext()`; route handlers and tests use `getContext()`.
- Before using a third-party CLI or API (agent-browser, Obscura, Cloudflare Browser Run, browser-use), read its current help output or documentation and follow what it says over what this plan assumes; record any difference as a ruling.

## Review Focus

1. **Soft blocks.** A store answers with a challenge or "access denied" page, often with status 200 or no status at all (CLI runners). It must be reported as `blocked` with the reason, never as "0 products". A normal page from which the parser reads nothing is a different outcome with its own message. (Tests in Tasks 5 and 12.)
2. **Runner trouble.** The binary is missing, exits non-zero, hangs, floods output or returns something that is not what was asked for. The job fails with a readable reason and the worker takes the next job. (Tests in Tasks 6 and 13.)
3. **A worker that dies mid-job.** The job must not stay `running` forever: a later worker start, or the periodic check, marks it failed. The web app says the worker is offline and keeps accepting requests. (Tests in Tasks 3 and 13.)
4. **Hostile or sloppy page data.** Product links that are `javascript:`, `data:`, `http:` or on another host; relative links; titles with markup; prices that are zero, negative, absurd or missing; duplicate products. Each is dropped or cleaned; nothing unvalidated reaches the database or a link the user can click. (Tests in Task 7.)
5. **Requests that overlap.** Crawl clicked twice, two workers started, "Reset to samples" pressed during a crawl. One active listing job per store, each job claimed once, reset refused while a crawl is active. (Tests in Tasks 3 and 14.)

---

## File Structure

```
packages/core/src/
  price.ts, tags.ts, engine/filter.ts     hardened (Task 1)
  schema.ts                               https product links; RunnerId, CrawlJob, CrawlDepth schemas
packages/db/src/
  connection.ts                           race-safe migrations; migration 2
  jobs.ts                                 crawl job queue
  worker-state.ts                         worker heartbeat and runner availability
  products.ts                             replaceStoreCrawl, applyProductDetails, dropped-row reporting
packages/parsers/
  src/types.ts                            PageResult, RawProduct, BrowserRunner, RetailerParser, CrawlOutcome
  src/honest/allowlist.ts                 assertAllowedUrl
  src/honest/robots.ts                    parseRobots, isAllowedByRobots
  src/honest/block.ts                     detectBlock
  src/exec.ts                             Exec type and the real execFile wrapper
  src/runners/{agent-browser,obscura,cloudflare,browser-use}.ts, src/runners/index.ts
  src/extract/{jsonld,embedded,dom,discover,pagination}.ts
  src/normalize.ts                        toProductItem
  src/retailers/{hm,kappahl,ginatricot,generic,zalando,boozt,carlings,lindex,index}.ts
  src/crawl.ts                            crawlStore, readProductDetails
  src/fixtures/*.html
apps/worker/
  src/main.ts, src/loop.ts, src/log.ts, src/env.ts
workers/browser-use/extract.py
apps/web/
  app/crawl/page.tsx
  app/api/crawl/route.ts, app/api/crawl/reset/route.ts, app/api/looks/detail/route.ts
  components/crawl/CrawlPanel.tsx, components/look/CheckStockButton.tsx
.env.example
```

---

### Task 1: Harden the text helpers and the product link

Findings carried over from the plan A review. Crawled text makes them matter.

**Files:**
- Modify: `packages/core/src/price.ts`, `packages/core/src/tags.ts`, `packages/core/src/engine/filter.ts`, `packages/core/src/schema.ts`
- Test: `packages/core/src/price.test.ts`, `tags.test.ts`, `engine/filter.test.ts`, `schema.test.ts`

**Interfaces:**
- Produces: same signatures as today. `parseSEK` prefers a number that sits next to a currency marker (`kr`, `kr.`, `SEK`, `:-`, before or after), and falls back to a lone number only when the text has no marker. `deriveCategory` reads the head of the phrase: it ignores everything after a preposition (`med`, `with`, `i`, `in`, `för`, `for`, `och`, `and`) and returns the category of the last garment word before it. `matchesExclusion` no longer strips a final `s` from words that are already singular garment names ending in `s`: it compares the word and its plural explicitly instead of trimming.
- Produces: `ProductItemSchema.productUrl` accepts `https` only.

- [ ] **Step 1: Write the failing tests**

```ts
// price.test.ts
it.each([
  ['-20% 399 kr', 399], ['2 för 300 kr', 300], ['3-pack strumpor 99 kr', 99],
  ['499,95 SEK', 499.95], ['SEK 1 299', 1299], ['299,00 kr.', 299], ['Pris 599 kr.', 599],
])('reads the amount next to the currency in "%s"', (text, value) => expect(parseSEK(text)).toBe(value));
it('takes the first currency amount when a text holds two', () => expect(parseSEK('Ord. pris 599 kr 399 kr')).toBe(599));
it('still reads a lone number', () => expect(parseSEK('899')).toBe(899));
it('returns null for a percentage or a count with no price', () => {
  expect(parseSEK('-20%')).toBeNull();
  expect(parseSEK('3-pack')).toBeNull();
});

// tags.test.ts
it.each([
  ['Cargo jacket', 'outerwear'], ['Boot cut jeans', 'bottom'], ['Kappa T-shirt', 'top'],
  ['Jeans med bälte', 'bottom'], ['Väska i nylon', 'accessory'], ['Skjortjacka', 'outerwear'],
])('categorises %s by its head word', (text, category) => expect(deriveCategory(text)).toBe(category));

// filter.test.ts
it('does not confuse shorts with short sleeves', () => {
  expect(matchesExclusion(p('Short sleeve shirt'), 'shorts')).toBe(false);
  expect(matchesExclusion(p('Cargo shorts'), 'shorts')).toBe(true);
  expect(matchesExclusion(p('Band tees 3-pack'), 'band tee')).toBe(true);
});

// schema.test.ts
it('accepts only https product links', () => {
  for (const url of ['http://www.zalando.se/x', 'javascript:alert(1)', 'data:text/html,x', 'ftp://www.zalando.se/x'])
    expect(ProductItemSchema.safeParse({ ...product, productUrl: url }).success).toBe(false);
});
```

- [ ] **Step 2: Run and see them fail** — `pnpm vitest run packages/core`, expected FAIL on the new cases only.
- [ ] **Step 3: Implement the four changes.** Keep every existing test green; the earlier price table (`1 299 kr`, `1.299,00 kr`, `1299:-`, `Från 499 kr`, `SEK 2 000`) must still pass.
- [ ] **Step 4: Run the whole suite** — `pnpm vitest run`, expected PASS.
- [ ] **Step 5: Commit** — `fix(core): read the price next to the currency`, `fix(core): categorise garments by their head word`, `fix(core): match exclusions without trimming singular words`, `fix(core): accept only https product links`.

---

### Task 2: Race-safe migrations, crawl tables, visible data loss

**Files:**
- Modify: `packages/db/src/connection.ts`, `packages/db/src/products.ts`, `packages/db/src/profiles.ts`, `packages/db/src/owned.ts`, `packages/db/src/index.ts`
- Create: `packages/db/src/report.ts`
- Test: `packages/db/src/connection.test.ts`, extend `products.test.ts`

**Interfaces:**
- Produces: `openDb` unchanged in signature. `migrate` takes the write lock first (`BEGIN IMMEDIATE`), re-reads `user_version` inside it, and applies only what is still missing, so the app and the worker can start at the same moment.
- Produces migration 2: tables `crawl_jobs(id TEXT PRIMARY KEY, kind, store_id, status, created_at, data)` with an index on `(status, created_at)` and a partial unique index allowing one row per `store_id` where `kind = 'listing' AND status IN ('queued','running')`; `worker_state(id INTEGER PRIMARY KEY CHECK (id = 1), heartbeat_at TEXT NOT NULL, data TEXT NOT NULL)`.
- Produces: `onDroppedRow(listener: (info: { table: string; id: string; reason: string }) => void): () => void` in `report.ts`. Every reader that skips a row which fails validation calls it. The default listener writes one line to `console.warn`. Returns an unsubscribe function.

- [ ] **Step 1: Write the failing tests**

```ts
// connection.test.ts
it('applies each migration once when two connections open the same new file', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'stilindex-db-')), 'a.db');
  const a = openDb(file);
  const b = openDb(file);
  expect(b.prepare('PRAGMA user_version').get()).toEqual({ user_version: 2 });
  for (const table of ['products', 'profiles', 'owned_items', 'crawl_jobs', 'worker_state'])
    expect(a.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name=?").get(table)).toEqual({ n: 1 });
});
it('upgrades a version-1 database without losing rows', () => {
  // build a v1 file by hand (the three plan A tables, user_version 1, one product row), then openDb(file)
  expect(getProducts(db, ['zalando:kept'])).toHaveLength(1);
  expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 2 });
});

// products.test.ts
it('reports a stored row it has to skip', () => {
  const seen: unknown[] = [];
  const stop = onDroppedRow((info) => seen.push(info));
  // insert one corrupt row as in the existing "skips a stored row" test, then read
  expect(seen).toEqual([{ table: 'products', id: 'zalando:corrupt', reason: expect.any(String) }]);
  stop();
});
```

- [ ] **Step 2: Run and see them fail** — `pnpm vitest run packages/db`.
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the whole suite** — expected PASS.
- [ ] **Step 5: Commit** — `fix(db): take the write lock before migrating`, `feat(db): add crawl job and worker state tables`, `feat(db): report rows dropped on read`.

---

### Task 3: Crawl job queue and worker state

**Files:**
- Modify: `packages/core/src/schema.ts`, `packages/core/src/index.ts`
- Create: `packages/db/src/jobs.ts`, `packages/db/src/worker-state.ts`
- Modify: `packages/db/src/index.ts`
- Test: `packages/db/src/jobs.test.ts`, `packages/db/src/worker-state.test.ts`

**Interfaces:**
- Produces in core:
  - `RUNNER_IDS = ['agent-browser','obscura','cloudflare','browser-use']`, `RunnerIdSchema`, `type RunnerId`.
  - `CrawlDepthSchema` = `'shallow' | 'normal' | 'deep'`; `PAGES_PER_LISTING: Record<CrawlDepth, number>` = `{ shallow: 1, normal: 3, deep: 8 }`.
  - `CrawlJobSchema` / `type CrawlJob`: `id` (uuid), `kind: 'listing' | 'detail'`, `storeId`, `department`, `depth`, `productIds: string[]` (product ids, at most 5, empty for listing jobs), `status: 'queued' | 'running' | 'done' | 'blocked' | 'failed'`, `runner: RunnerId | null`, `pagesDone`, `itemsFound` (non-negative integers), `message` (string, at most 500), `createdAt`, `startedAt`, `finishedAt` (ISO or null).
  - `RunnerStatusSchema` / `type RunnerStatus`: `{ id: RunnerId; available: boolean; reason: string; version: string | null }`.
- Produces in db:
  - `enqueueJob(db, input: { kind; storeId; department; depth; productIds?: string[] }, now?: Date): { job: CrawlJob; created: boolean }` — a second listing request for a store that already has a queued or running listing job returns that job with `created: false`.
  - `claimNextJob(db, now?: Date): CrawlJob | null` — atomically moves the oldest queued job to `running` and returns it. Two callers never receive the same job.
  - `updateJobProgress(db, id, progress: { pagesDone: number; itemsFound: number; runner: RunnerId | null }): void`
  - `finishJob(db, id, result: { status: 'done' | 'blocked' | 'failed'; message: string }, now?: Date): void` — ignored if the job is not `running`.
  - `failStaleJobs(db, heartbeatMaxAgeMs: number, now?: Date): number` — marks every `running` job failed with the message `The crawl worker stopped before this finished.` when the worker heartbeat is older than the limit or missing; returns how many.
  - `latestJobs(db): CrawlJob[]` — per store, its active listing job if any, else its most recent listing job; plus every detail job from the last hour. Newest first.
  - `hasActiveJob(db): boolean`
  - `beat(db, runners: RunnerStatus[], now?: Date): void`; `readWorkerState(db, maxAgeMs: number, now?: Date): { online: boolean; heartbeatAt: string | null; runners: RunnerStatus[] }`.

- [ ] **Step 1: Write the failing tests**

```ts
// jobs.test.ts
const listing = { kind: 'listing', storeId: 'hm', department: 'men', depth: 'shallow' } as const;
it('keeps one active listing job per store', () => {
  const first = enqueueJob(db, listing);
  const again = enqueueJob(db, listing);
  expect(first.created).toBe(true);
  expect(again).toEqual({ job: first.job, created: false });
  expect(enqueueJob(db, { ...listing, storeId: 'kappahl' }).created).toBe(true);
});
it('lets a store be crawled again once its job has finished', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db);
  finishJob(db, job.id, { status: 'done', message: 'ok' });
  expect(enqueueJob(db, listing).created).toBe(true);
});
it('hands each job to one claimer only, oldest first', () => {
  const a = enqueueJob(db, listing, new Date('2026-12-05T10:00:00Z')).job;
  const b = enqueueJob(db, { ...listing, storeId: 'kappahl' }, new Date('2026-12-05T10:00:01Z')).job;
  const second = openDb(file);                       // a second connection, as a second worker would have
  expect(claimNextJob(db)?.id).toBe(a.id);
  expect(claimNextJob(second)?.id).toBe(b.id);
  expect(claimNextJob(db)).toBeNull();
});
it('records progress and the outcome', () => {
  const { job } = enqueueJob(db, listing);
  claimNextJob(db);
  updateJobProgress(db, job.id, { pagesDone: 2, itemsFound: 72, runner: 'agent-browser' });
  finishJob(db, job.id, { status: 'blocked', message: 'The store answered with a challenge page.' });
  expect(latestJobs(db)[0]).toMatchObject({ status: 'blocked', pagesDone: 2, itemsFound: 72, runner: 'agent-browser', message: 'The store answered with a challenge page.' });
});
it('does not let a finished job be finished again', () => {
  const { job } = enqueueJob(db, listing); claimNextJob(db);
  finishJob(db, job.id, { status: 'done', message: 'first' });
  finishJob(db, job.id, { status: 'failed', message: 'second' });
  expect(latestJobs(db)[0]).toMatchObject({ status: 'done', message: 'first' });
});
it('fails running jobs when the worker has gone quiet, and only then', () => {
  const { job } = enqueueJob(db, listing); claimNextJob(db);
  beat(db, [], new Date('2026-12-05T10:00:00Z'));
  expect(failStaleJobs(db, 15_000, new Date('2026-12-05T10:00:10Z'))).toBe(0);
  expect(failStaleJobs(db, 15_000, new Date('2026-12-05T10:01:00Z'))).toBe(1);
  expect(latestJobs(db)[0]).toMatchObject({ id: job.id, status: 'failed', message: 'The crawl worker stopped before this finished.' });
  expect(hasActiveJob(db)).toBe(false);
});
it('rejects more than five products in a detail job, and ids that are not product ids', () => {
  expect(() => enqueueJob(db, { ...listing, kind: 'detail', productIds: Array(6).fill('hm:1') })).toThrow();
  expect(() => enqueueJob(db, { ...listing, kind: 'detail', productIds: ['owned:1'] })).toThrow();
});

// worker-state.test.ts
it('is offline before the first heartbeat and after it goes stale', () => {
  expect(readWorkerState(db, 15_000)).toEqual({ online: false, heartbeatAt: null, runners: [] });
  const runners = [{ id: 'agent-browser', available: true, reason: '', version: '0.45.0' }] as const;
  beat(db, [...runners], new Date('2026-12-05T10:00:00Z'));
  expect(readWorkerState(db, 15_000, new Date('2026-12-05T10:00:05Z'))).toMatchObject({ online: true, runners });
  expect(readWorkerState(db, 15_000, new Date('2026-12-05T10:00:30Z')).online).toBe(false);
});
```

- [ ] **Step 2: Run and see them fail** — `pnpm vitest run packages/db`.
- [ ] **Step 3: Implement.** `claimNextJob` runs inside `BEGIN IMMEDIATE` so a second connection waits rather than reading the same row.
- [ ] **Step 4: Run the whole suite** — expected PASS.
- [ ] **Step 5: Commit** — `feat(core): add crawl job, depth and runner schemas`, `feat(db): add the crawl job queue`, `feat(db): track the worker heartbeat and runner availability`.

---

### Task 4: Writing crawl results

**Files:**
- Modify: `packages/db/src/products.ts`
- Test: extend `packages/db/src/products.test.ts`

**Interfaces:**
- Produces: `replaceStoreCrawl(db, storeId: StoreId, items: ProductItem[]): { inserted: number; removed: number }` — in one transaction, deletes that store's crawled rows and inserts the new ones. Refuses (throws) if any item belongs to another store or is not `source: 'crawl'`; in that case nothing changes. Sample rows are never touched.
- Produces: `applyProductDetails(db, details: { id: string; sizes: string[]; inStock: boolean; gtin: string | null }[], now?: Date): number` — updates only existing crawled products, sets `detailFetchedAt`, returns how many were updated.
- Produces: `crawledStores(db): { storeId: StoreId; count: number; lastFetchedAt: string }[]`.

- [ ] **Step 1: Write the failing tests** — replacing one store leaves another store's crawled rows and all sample rows alone; a batch containing a product of another store throws and changes nothing; `applyProductDetails` ignores unknown ids and sample ids and stamps `detailFetchedAt`; `crawledStores` counts per store.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the whole suite.**
- [ ] **Step 5: Commit** — `feat(db): replace a store's crawled products atomically`, `feat(db): apply product details from a detail read`.

---

### Task 5: Parsers package, honesty rules

**Files:**
- Create: `packages/parsers/package.json` (`@stilindex/parsers`, depends on `@stilindex/core` and `cheerio`), `tsconfig.json`, `src/types.ts`, `src/honest/allowlist.ts`, `src/honest/robots.ts`, `src/honest/block.ts`, `src/index.ts`
- Test: `src/honest/allowlist.test.ts`, `robots.test.ts`, `block.test.ts`

**Interfaces:**
- Produces in `types.ts`:

```ts
interface PageResult { url: string; finalUrl: string; status: number | null; html: string; runner: RunnerId; fetchedAt: string }
interface RawProduct {
  sku: string | null; url: string; title: string; brand: string | null;
  priceSEK: number | null; priceText: string | null; originalPriceSEK: number | null; originalPriceText: string | null;
  imageUrl: string | null; colour: string | null;
  inStock: boolean | null; sizes: string[] | null; gtin: string | null;
}
interface FetchOptions { timeoutMs: number }
interface BrowserRunner {
  id: RunnerId;
  capabilities: { html: boolean; structured: boolean };
  detect(): Promise<RunnerStatus>;
  fetchHtml?(url: string, options: FetchOptions): Promise<PageResult>;
  extractStructured?(url: string, jsonSchema: object, prompt: string, options: FetchOptions): Promise<unknown>;
}
interface RetailerParser {
  storeId: StoreId;
  inspection: 'inspected' | 'uninspected';
  preferredRunners: RunnerId[];
  /** Known category pages, or 'discover' to find them from the entry page's links. */
  listingUrls(department: Department, category: Category): string[] | 'discover';
  /** The address of page n (2 or more) of a listing, or null when the store's paging is unknown. */
  pageUrl(listingUrl: string, page: number, previous: PageResult): string | null;
  parseListing(page: PageResult): RawProduct[];
  parseProduct(page: PageResult): Pick<RawProduct, 'sizes' | 'inStock' | 'gtin'>;
  structuredPrompt: string;
  toOutboundUrl?(productUrl: string): string;
}
class RunnerError extends Error { constructor(readonly code: 'missing' | 'timeout' | 'exit' | 'bad-output' | 'http' | 'config', message: string) }
```

- Produces: `assertAllowedUrl(storeId: StoreId, url: string): URL` — returns the parsed URL or throws `Error` when the scheme is not `https`, the host is not one of the store's hosts, or the URL carries credentials.
- Produces: `parseRobots(text: string): RobotsRules`; `isAllowedByRobots(rules: RobotsRules, pathAndQuery: string): boolean` using the `User-agent: *` group, `Allow`/`Disallow` with `*` and `$`, longest match wins, `Allow` wins a tie; `crawlDelayMs(rules): number | null`.
- Produces: `detectBlock(page: PageResult): { blocked: true; reason: string } | { blocked: false }`. Blocked when the status is 401, 403, 407, 429 or 503; or when the page shows known challenge markers (`captcha`, `px-captcha`, `cf-challenge`, `challenge-platform`, `Access Denied`, `Pardon Our Interruption`, `are you a robot`, `är du en robot`, `unusual traffic`, `verify you are human`) **and** has no product-like content; or when the body is under 2 000 characters with no links. The reason names what was seen, for example `The store answered 403.` or `The store showed a challenge page ("captcha").`.

- [ ] **Step 1: Write the failing tests**

```ts
// allowlist.test.ts
it('allows https on the store’s hosts only', () => {
  expect(assertAllowedUrl('hm', 'https://www2.hm.com/sv_se/herr/produkter/jeans.html').pathname).toBe('/sv_se/herr/produkter/jeans.html');
  for (const bad of ['http://www2.hm.com/x', 'https://www2.hm.com.evil.example/x', 'https://evil.example/?u=www2.hm.com',
                     'https://user:pass@www2.hm.com/x', 'javascript:alert(1)', 'file:///etc/passwd', 'https://127.0.0.1/x', 'not a url'])
    expect(() => assertAllowedUrl('hm', bad)).toThrow();
  expect(() => assertAllowedUrl('kappahl', 'https://www2.hm.com/x')).toThrow();
});

// robots.test.ts — rules quoted from the three inspected stores
const hm = parseRobots('User-agent: *\nDisallow: */search-results.html*\nDisallow: /*.product-article-\nDisallow: /reviews/\n\nUser-agent: Baiduspider\nDisallow: /\n');
it('applies the wildcard group', () => {
  expect(isAllowedByRobots(hm, '/sv_se/herr/produkter/jeans.html?page=2')).toBe(true);
  expect(isAllowedByRobots(hm, '/sv_se/search-results.html?q=x')).toBe(false);
  expect(isAllowedByRobots(hm, '/reviews/1')).toBe(false);
});
it('handles query rules, $ anchors and Allow overriding Disallow', () => {
  const gina = parseRobots('User-agent: *\nDisallow: *?sort\nDisallow: */api/*\nDisallow: */checkout');
  expect(isAllowedByRobots(gina, '/se/klader/knitted')).toBe(true);
  expect(isAllowedByRobots(gina, '/se/klader/knitted?sort=price')).toBe(false);
  const mixed = parseRobots('User-agent: *\nDisallow: /a\nAllow: /a/public$\n');
  expect(isAllowedByRobots(mixed, '/a/public')).toBe(true);
  expect(isAllowedByRobots(mixed, '/a/public/x')).toBe(false);
});
it('allows everything when there are no rules, and reads Crawl-delay', () => {
  expect(isAllowedByRobots(parseRobots(''), '/anything')).toBe(true);
  expect(crawlDelayMs(parseRobots('User-agent: *\nCrawl-delay: 5'))).toBe(5000);
  expect(crawlDelayMs(hm)).toBeNull();
});
it('survives junk', () => expect(() => parseRobots('\u0000<html>not robots</html>\nDisallow')).not.toThrow());

// block.test.ts — page(status, html) builds a PageResult
it.each([[403, 'The store answered 403.'], [429, 'The store answered 429.'], [503, 'The store answered 503.']])(
  'treats status %i as blocked', (status, reason) => expect(detectBlock(page(status, '<html></html>'))).toEqual({ blocked: true, reason }));
it('sees a challenge page served with status 200 or no status', () => {
  const html = '<html><body><h1>Pardon Our Interruption</h1><div id="px-captcha"></div></body></html>';
  expect(detectBlock(page(200, html)).blocked).toBe(true);
  expect(detectBlock(page(null, html)).blocked).toBe(true);
});
it('does not mistake a product page that mentions a captcha script for a block', () => {
  const html = `<html><body>${'<article><a href="/p/1">Jeans</a><span>299 kr</span></article>'.repeat(12)}<script src="/recaptcha.js"></script></body></html>`;
  expect(detectBlock(page(200, html))).toEqual({ blocked: false });
});
it('treats a near-empty page as blocked', () => expect(detectBlock(page(200, '<html><body></body></html>')).blocked).toBe(true));
```

- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** Add `packages/parsers` to the workspace; export everything from `src/index.ts`.
- [ ] **Step 4: Run the whole suite, typecheck, lint.**
- [ ] **Step 5: Commit** — `chore(parsers): add the parsers package and its types`, `feat(parsers): allow only https requests to a store's own hosts`, `feat(parsers): read robots.txt rules`, `feat(parsers): detect blocked and challenge pages`.

---

### Task 6: The four runners

**Files:**
- Create: `packages/parsers/src/exec.ts`, `src/runners/agent-browser.ts`, `obscura.ts`, `cloudflare.ts`, `browser-use.ts`, `src/runners/index.ts`
- Test: `src/runners/runners.test.ts`

**Interfaces:**
- Produces: `type Exec = (file: string, args: string[], options: { timeoutMs: number; maxBytes: number; env?: Record<string, string> }) => Promise<{ stdout: string; stderr: string }>`; `realExec: Exec` built on `node:child_process.execFile`, rejecting with `RunnerError` codes `missing` (ENOENT), `timeout`, `exit` (message carries the last 300 characters of stderr).
- Produces factory functions, each taking its dependencies so tests can fake them:
  - `agentBrowserRunner(deps: { exec: Exec; bin: string; chromePath?: string }): BrowserRunner` — HTML only. One fetch is three commands against a session named `stilindex-<random>`: `open <url>`, a command that returns the rendered document's HTML, then `close`. `close` always runs, also after a failure. `AGENT_BROWSER_EXECUTABLE_PATH` is passed in `env` when `chromePath` is set.
  - `obscuraRunner(deps: { exec: Exec; bin: string }): BrowserRunner` — HTML only: `fetch <url> --dump html`.
  - `cloudflareRunner(deps: { fetch: typeof fetch; accountId?: string; apiToken?: string; sleep: (ms: number) => Promise<void> }): BrowserRunner` — both modes. `POST https://api.cloudflare.com/client/v4/accounts/<accountId>/browser-run/content` with `{ url }` for HTML and `…/browser-run/json` with `{ url, prompt, response_format: { type: 'json_schema', json_schema } }` for structured, `Authorization: Bearer <token>`. On 429 it waits for `Retry-After` (at most 30 s) and retries once.
  - `browserUseRunner(deps: { exec: Exec; uvBin: string; scriptPath: string; env: Record<string, string | undefined> }): BrowserRunner` — structured only: `uv run --script <scriptPath> --url <url> --schema <json> --prompt <text>`, expecting `{"ok":true,"data":…}` on stdout.
  - `createRunners(env: Record<string, string | undefined>, deps?): BrowserRunner[]`; `pickRunner(preferred: RunnerId[], statuses: RunnerStatus[], runners: BrowserRunner[]): BrowserRunner | null` — the first preferred runner that is available, else the first available runner of any kind, else `null`.
- `detect()` never throws. Reasons are instructions: `Not installed. Add it with "pnpm add agent-browser".`, `Not on PATH. Install Obscura and verify its checksum (see README).`, `Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.`, `Needs uv and one of OPENAI_API_KEY, ANTHROPIC_API_KEY or GOOGLE_API_KEY in .env.`.

- [ ] **Step 1: Read the tools first.** Run `agent-browser --help` (after it is installed in Task 13; until then use its documentation at agent-browser.dev), read the Obscura README, the Cloudflare Browser Run quick-action pages and the browser-use quickstart. Note the exact command that returns page HTML from agent-browser and the JSON envelope it uses. Record any difference from this plan as a ruling.

- [ ] **Step 2: Write the failing tests**

```ts
const calls: { file: string; args: string[]; env?: Record<string, string> }[] = [];
const fakeExec = (responses: (string | Error)[]): Exec => async (file, args, options) => {
  calls.push({ file, args, env: options.env });
  const next = responses.shift();
  if (next instanceof Error) throw next;
  return { stdout: next ?? '', stderr: '' };
};

it('never passes a stealth option, in any runner', async () => {
  // run a fetch or extraction through all four runners with fakes, then:
  const everything = JSON.stringify([calls, cloudflareBodies]);
  expect(everything).not.toMatch(/stealth/i);
  expect(everything).not.toMatch(/proxy/i);
});
it('agent-browser opens, reads and always closes its session', async () => {
  const runner = agentBrowserRunner({ exec: fakeExec([OPEN_OK, new RunnerError('exit', 'boom')]), bin: 'agent-browser' });
  await expect(runner.fetchHtml!('https://www2.hm.com/x', { timeoutMs: 1000 })).rejects.toMatchObject({ code: 'exit' });
  expect(calls.at(-1)!.args).toContain('close');
  expect(new Set(calls.map((c) => c.args[c.args.indexOf('--session') + 1])).size).toBe(1);
});
it('passes the URL as one argument, never through a shell', async () => {
  const url = 'https://www2.hm.com/x?a=1&b=$(rm -rf ~)';
  await obscuraRunner({ exec: fakeExec(['<html></html>']), bin: 'obscura' }).fetchHtml!(url, { timeoutMs: 1000 });
  expect(calls.at(-1)!.args).toEqual(['fetch', url, '--dump', 'html']);
});
it('reports a missing binary, a timeout and bad output as unavailable or failed, without throwing from detect', async () => {
  expect(await obscuraRunner({ exec: fakeExec([new RunnerError('missing', 'x')]), bin: 'obscura' }).detect())
    .toMatchObject({ available: false, reason: expect.stringContaining('Not on PATH') });
  await expect(browserUseRunner({ exec: fakeExec(['not json']), uvBin: 'uv', scriptPath: 'x.py', env: { OPENAI_API_KEY: 'k' } })
    .extractStructured!('https://www2.hm.com/x', {}, 'p', { timeoutMs: 1000 })).rejects.toMatchObject({ code: 'bad-output' });
});
it('cloudflare needs both credentials, sends the bearer token, and waits once on 429', async () => {
  expect((await cloudflareRunner({ fetch: fakeFetch([]), sleep }).detect()).available).toBe(false);
  const runner = cloudflareRunner({ fetch: fakeFetch([res(429, {}, { 'retry-after': '2' }), res(200, { success: true, result: '<html>ok</html>' })]), accountId: 'acc', apiToken: 'tok', sleep });
  expect((await runner.fetchHtml!('https://www2.hm.com/x', { timeoutMs: 1000 })).html).toBe('<html>ok</html>');
  expect(slept).toEqual([2000]);
  expect(requests[0]).toMatchObject({ url: 'https://api.cloudflare.com/client/v4/accounts/acc/browser-run/content', headers: { authorization: 'Bearer tok' } });
});
it('cloudflare gives up after a second 429 and never echoes the token', async () => {
  const err = await cloudflareRunner({ fetch: fakeFetch([res(429, {}), res(429, {})]), accountId: 'acc', apiToken: 'tok', sleep })
    .fetchHtml!('https://www2.hm.com/x', { timeoutMs: 1000 }).catch((e) => e);
  expect(err).toMatchObject({ code: 'http' });
  expect(String(err.message)).not.toContain('tok');
});
it('browser-use is unavailable without a model key and never uses the hosted browser', async () => {
  expect((await browserUseRunner({ exec: fakeExec(['uv 0.10']), uvBin: 'uv', scriptPath: 'x.py', env: {} }).detect()).available).toBe(false);
  expect((await browserUseRunner({ exec: fakeExec(['uv 0.10']), uvBin: 'uv', scriptPath: 'x.py', env: { BROWSER_USE_API_KEY: 'cloud' } }).detect()).available).toBe(false);
});
it('picks the first available preferred runner, then any available one', () => {
  expect(pickRunner(['cloudflare', 'agent-browser'], statuses({ 'agent-browser': true }), all)?.id).toBe('agent-browser');
  expect(pickRunner(['obscura'], statuses({ 'browser-use': true }), all)?.id).toBe('browser-use');
  expect(pickRunner(['obscura'], statuses({}), all)).toBeNull();
});
```

- [ ] **Step 3: Run and see them fail.**
- [ ] **Step 4: Implement.** Default timeout 45 s per page, output cap 20 MB.
- [ ] **Step 5: Run the whole suite, typecheck, lint.**
- [ ] **Step 6: Commit** — one commit per runner (`feat(parsers): add the agent-browser runner`, and so on), then `feat(parsers): choose a runner from what is available`.

---

### Task 7: Extraction helpers and normalisation

**Files:**
- Create: `packages/parsers/src/extract/jsonld.ts`, `embedded.ts`, `dom.ts`, `discover.ts`, `pagination.ts`, `src/normalize.ts`
- Test: one test file beside each

**Interfaces:**
- `readJsonLd(html: string): unknown[]` — every `application/ld+json` block that parses, with `@graph` flattened; a broken block is skipped.
- `productsFromJsonLd(html: string): RawProduct[]` — from `ItemList` items and stand-alone `Product` nodes: name, brand (string or `{ name }`), `offers.price`/`lowPrice` with `priceCurrency` `SEK` only, first image, url, `sku`, `gtin13`/`gtin`.
- `readScriptJson(html: string, scriptId: string): unknown | null` — the JSON content of `<script id="…">`.
- `readAssignedJson(html: string, variable: string): unknown | null` — the object literal assigned to `window.X = {…}` inside an inline script, found by brace matching that respects strings, then `JSON.parse`.
- `productsFromEmbeddedJson(value: unknown): RawProduct[]` — walks any JSON value and returns the largest array of at least four objects that each carry a name or title, a price-like field and a link-like field; used only by the generic parser.
- `productsFromDom(html: string): RawProduct[]` — generic last resort: links that contain an image and sit next to price-like text.
- `detailFromJsonLd(html: string): Pick<RawProduct, 'sizes' | 'inStock' | 'gtin'>` — from a `Product` node: `gtin13`/`gtin`, `offers.availability` (`InStock` / `OutOfStock`), size names from `hasVariant` or multiple offers.
- `discoverListingUrls(html: string, baseUrl: string, storeId: StoreId, department: Department, category: Category): string[]` — same-host links whose path or text matches the category's Swedish or English words and, when the department is `men` or `women`, that department's words (`herr`, `man`, `men` / `dam`, `kvinna`, `women`) and not the other's; at most two, shortest path first.
- `nextPageFromLinks(html: string, currentUrl: string): string | null` — `<link rel="next">` or `a[rel="next"]`.
- `toProductItem(raw: RawProduct, context: { storeId: StoreId; department: Department; category: Category; pageUrl: string; fetchedAt: string }): ProductItem | null`:
  - link resolved against `pageUrl`; must pass `assertAllowedUrl`, else `null`
  - id `<storeId>:<sku>` when the sku fits the id alphabet, else `<storeId>:u<16 hex of a hash of the link's path>`
  - title stripped of tags and control characters, whitespace collapsed, cut to 200; empty gives `null`
  - price from `priceSEK`, else `parseSEK(priceText)`; must be above 0 and at most 1 000 000, else `null`
  - original price kept only when higher than the price; `discountPercent` from core
  - image resolved against `pageUrl`; must be `https`, else `null`
  - category from the listing; tags from `deriveTags` over title and colour
  - `inStock` defaults to `true`, `sizes` to `[]`; `detailFetchedAt` is `fetchedAt` when the listing already gave sizes, else `null`
  - the result must pass `ProductItemSchema`, else `null`
- `toProductItems(raws: RawProduct[], context): { items: ProductItem[]; dropped: number }` — also removes duplicates by id, keeping the first.

- [ ] **Step 1: Write the failing tests.** Besides the straightforward cases, these must be present:

```ts
// normalize.test.ts
const ctx = { storeId: 'hm', department: 'men', category: 'bottom', pageUrl: 'https://www2.hm.com/sv_se/herr/produkter/jeans.html', fetchedAt: '2026-12-05T10:00:00.000Z' } as const;
const raw = (over: Partial<RawProduct>): RawProduct => ({ sku: '1311674007', url: '/sv_se/productpage.1311674007.html', title: 'Regular Jeans', brand: 'H&M',
  priceSEK: 299, priceText: null, originalPriceSEK: null, originalPriceText: null, imageUrl: 'https://image.hm.com/a.jpg', colour: 'Svart', inStock: null, sizes: null, gtin: null, ...over });

it('builds a valid crawled product from a relative link', () => {
  expect(toProductItem(raw({}), ctx)).toMatchObject({ id: 'hm:1311674007', productUrl: 'https://www2.hm.com/sv_se/productpage.1311674007.html',
    source: 'crawl', category: 'bottom', colorTags: ['black'], priceSEK: 299, detailFetchedAt: null });
});
it.each(['javascript:alert(1)', 'data:text/html,x', 'http://www2.hm.com/p', 'https://evil.example/p', '//evil.example/p', ''])(
  'drops a product whose link is %s', (url) => expect(toProductItem(raw({ url }), ctx)).toBeNull());
it.each([0, -5, 1_000_001, Number.NaN])('drops a product priced %s', (priceSEK) => expect(toProductItem(raw({ priceSEK }), ctx)).toBeNull());
it('drops a product with no readable price, no title or no https image', () => {
  expect(toProductItem(raw({ priceSEK: null, priceText: 'Slutsåld' }), ctx)).toBeNull();
  expect(toProductItem(raw({ title: ' <b></b> ' }), ctx)).toBeNull();
  expect(toProductItem(raw({ imageUrl: 'http://image.hm.com/a.jpg' }), ctx)).toBeNull();
  expect(toProductItem(raw({ imageUrl: null }), ctx)).toBeNull();
});
it('cleans markup out of a title', () =>
  expect(toProductItem(raw({ title: 'Regular <img src=x onerror=alert(1)> Jeans\u0000' }), ctx)?.title).toBe('Regular Jeans'));
it('hashes a sku that does not fit the id alphabet, stably', () => {
  const a = toProductItem(raw({ sku: 'AB.123/4' }), ctx)!; const b = toProductItem(raw({ sku: 'AB.123/4' }), ctx)!;
  expect(a.id).toMatch(/^hm:u[0-9a-f]{16}$/); expect(a.id).toBe(b.id);
});
it('reads a price from text and keeps a higher original price only', () => {
  expect(toProductItem(raw({ priceSEK: null, priceText: '179,70 kr.', originalPriceText: 'Ursprungspris: 599 kr.' }), ctx))
    .toMatchObject({ priceSEK: 179.7, originalPriceSEK: 599, discountPercent: 70 });
  expect(toProductItem(raw({ originalPriceSEK: 199 }), ctx)?.originalPriceSEK).toBeNull();
});
it('marks stock as known when the listing carried sizes', () =>
  expect(toProductItem(raw({ sizes: ['30/32'], inStock: true }), ctx)).toMatchObject({ sizes: ['30/32'], detailFetchedAt: ctx.fetchedAt }));
it('removes duplicates and counts what it dropped', () =>
  expect(toProductItems([raw({}), raw({}), raw({ url: 'javascript:1' })], ctx)).toMatchObject({ items: [{ id: 'hm:1311674007' }], dropped: 2 }));
```

Also: JSON-LD with a broken block beside a good one; `@graph`; a price in `EUR` ignored; `readAssignedJson` with braces inside strings and with trailing script after the object; `productsFromEmbeddedJson` picking the product array out of a nested object; `discoverListingUrls` choosing `/herr/jeans` over `/dam/jeans` for `men`, ignoring off-host and `javascript:` links; `nextPageFromLinks` resolving a relative link.

- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the whole suite, typecheck, lint.**
- [ ] **Step 5: Commit** — one commit per helper file, then `feat(parsers): normalise raw products into validated items`.

---

### Task 8: H&M parser

Structure recorded on 2026-12-05 from `https://www2.hm.com/sv_se/herr/produkter/jeans.html`:

- Men's listings: `/sv_se/herr/produkter/<slug>.html`, `/sv_se/herr/skor/visa-alla.html`, `/sv_se/herr/accessoarer/visa-alla.html`. Slugs seen: `t-shirts-linnen`, `jeans`, `byxor`, `ytterplagg`. Women's slugs were not inspected.
- Paging: `?page=<n>`; 36 products per page.
- `<script id="__NEXT_DATA__">`: products at `props.pageProps.plpProps.productListingSectionProps.productListingData.hits[]` with `title`, `brandName`, `pdpUrl`, `articleCode`, `prices[]` (`price`, `priceType`: `whitePrice` seen; `redPrice` and `yellowPrice` exist but were empty), `imageProductSrc`, `sizes[]` (`name`, `stock` as a number).
- Fallback: JSON-LD `ItemList` (script id `product-list-carousel-schema`) with name, image, relative url, `offers.price`, `SEK`, no brand.
- Card price text looks like `299,00 kr.`.
- robots.txt disallows `*/search-results.html*`, `/*.product-article-`, `/reviews/`, `/m/`; category pages and `?page=` are allowed.

**Files:**
- Create: `packages/parsers/src/retailers/hm.ts`, `src/fixtures/hm-listing.html`
- Test: `src/retailers/hm.test.ts`

**Interfaces:**
- Produces: `hmParser: RetailerParser` with `inspection: 'inspected'`, `preferredRunners: ['cloudflare', 'agent-browser', 'obscura']`.
  - `listingUrls('men', category)`: top → `t-shirts-linnen`; bottom → `jeans`, `byxor`; outerwear → `ytterplagg`; footwear → `skor/visa-alla`; accessory → `accessoarer/visa-alla`. `women` → `'discover'`. `all` → the men's list.
  - `pageUrl(listing, n)` → the listing with `page=n`.
  - `parseListing`: hydration data first; when it is missing or its shape has changed, `productsFromJsonLd`. Current price is the `redPrice` or `yellowPrice` entry when one exists, otherwise `whitePrice`; the white price then becomes the original price. `sizes` are the names with stock above 0; `inStock` is true when any size has stock.
  - `parseProduct` → `detailFromJsonLd`.

The fixture holds four invented products in the recorded shape, one of them reduced (a `redPrice` beside its `whitePrice`) and one with every size at stock 0, plus the JSON-LD block.

- [ ] **Step 1: Write the failing tests** — four products read from the fixture with brand, relative link and image; the reduced one has price and original price the right way round; the sold-out one has `inStock: false` and no sizes; with the `__NEXT_DATA__` script removed, the JSON-LD fallback still returns four names and prices; with both removed, an empty list (never a throw); `pageUrl` adds or replaces `page`; every `listingUrls` result for `men` passes `assertAllowedUrl('hm', …)`; every product run through `toProductItem` is non-null.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** The treatment of `redPrice` is an assumption (no reduced product was on the inspected page); say so in a comment.
- [ ] **Step 4: Run the whole suite.**
- [ ] **Step 5: Commit** — `feat(parsers): add the H&M parser`.

---

### Task 9: Kappahl parser

Structure recorded from `https://www.kappahl.com/sv-se/herr/jeans`:

- Men's listings: `/sv-se/herr/<category>`; seen: `t-shirts--piketrojor`, `jeans`, `byxor`, `jackor--rockar`, `accessoarer`. No men's shoe category was seen.
- Paging: unknown (the inspected category had 13 products on one page).
- An inline script assigns `window.CURRENT_PAGE`; products at `CURRENT_PAGE.products[]` with `displayName`, `brandName`, `url` (relative), `code`, `price.current.inclVat`, `price.original.inclVat`, `images[].url` (relative; host `https://static.kappahl.com`), `color`, `buyable`.
- Fallback DOM: card `div[data-test-id="product-link"]` with `data-product-code`; link and title `a[data-scope-link="true"]`; image `picture img[itemprop="image"]`; price `span[aria-hidden="true"]` such as `599 kr.` or `179,70 kr.`; original price in a span reading `Ursprungspris: 599 kr.`.
- robots.txt disallows `*/search`, `*/favorites`, `/checkout`, `/kassan`, `*/virtual-category-root`.

**Files:**
- Create: `packages/parsers/src/retailers/kappahl.ts`, `src/fixtures/kappahl-listing.html`
- Test: `src/retailers/kappahl.test.ts`

**Interfaces:**
- Produces: `kappahlParser: RetailerParser`, `inspection: 'inspected'`, `preferredRunners: ['obscura', 'agent-browser', 'cloudflare']`.
  - `listingUrls('men', …)`: top → `t-shirts--piketrojor`; bottom → `jeans`, `byxor`; outerwear → `jackor--rockar`; accessory → `accessoarer`; footwear → `[]`. `women` → `'discover'`.
  - `pageUrl` → `nextPageFromLinks(previous.html, previous.finalUrl)`.
  - `parseListing`: `window.CURRENT_PAGE` first, DOM fallback. Image links get the static host. `inStock` from `buyable`.
  - `parseProduct` → `detailFromJsonLd`.

- [ ] **Step 1: Write the failing tests** — as for H&M: products from the assigned JSON (one reduced, one not buyable); the DOM fallback when the script is absent, reading `179,70 kr.` and `Ursprungspris: 599 kr.` correctly; neither present gives an empty list; relative image links become `https://static.kappahl.com/…`; all `men` listing links pass the allowlist; every product normalises.
- [ ] **Step 2–5:** as Task 8. Commit `feat(parsers): add the Kappahl parser`.

---

### Task 10: Gina Tricot parser

Structure recorded from `https://www.ginatricot.com/se/klader/klanningarjumpsuits`:

- Womenswear only. Listings: `/se/klader/<category>[/<subcategory>]`; seen: `knitted`, `loungewear`, `festklader`, `klanningarjumpsuits`, `trojor/koftorcardigans`.
- Paging: a "visa fler" button; whether `?page=2` works is unknown. 56 products on the first page.
- Card: `div[data-product-card="true"]` with `data-item-id`; link `a[data-prank]`; image `a[data-prank] > img` (`src`, title in `alt`); price `div.flex.gap-2 > p` such as `499,95 SEK`. No brand in the page: the store sells its own label.
- JSON-LD `ItemList` carries links only.
- The page's script payload contains a search vendor's API key. The parser reads the DOM only and never that payload.
- robots.txt disallows `*/search/`, `*?sort`, `*sizes=`, `*?colors`, `*/api/*`, `*/checkout`.

**Files:**
- Create: `packages/parsers/src/retailers/ginatricot.ts`, `src/fixtures/ginatricot-listing.html`
- Test: `src/retailers/ginatricot.test.ts`

**Interfaces:**
- Produces: `ginatricotParser: RetailerParser`, `inspection: 'inspected'`, `preferredRunners: ['obscura', 'agent-browser', 'cloudflare']`.
  - `listingUrls('men', …)` → `[]`. For `women` and `all`: top → `/se/klader/knitted`, `/se/klader/trojor/koftorcardigans`; every other category → `'discover'`.
  - `pageUrl` → `nextPageFromLinks(...)` (first page only until paging is known).
  - `parseListing` from the cards; brand `Gina Tricot`.

- [ ] **Step 1: Write the failing tests** — products from the cards with `499,95 SEK` read as 499.95; a card missing its price or link is skipped, the rest still returned; the fixture includes a script block holding a fake key-like string, and the test asserts no product field contains it; `listingUrls('men', 'top')` is `[]`.
- [ ] **Step 2–5:** as Task 8. Commit `feat(parsers): add the Gina Tricot parser`.

---

### Task 11: Generic parser, the four uninspected stores, registry

**Files:**
- Create: `packages/parsers/src/retailers/generic.ts`, `zalando.ts`, `boozt.ts`, `carlings.ts`, `lindex.ts`, `index.ts`, `src/fixtures/generic-entry.html`, `generic-listing-jsonld.html`, `generic-listing-embedded.html`
- Test: `src/retailers/generic.test.ts`, `src/retailers/registry.test.ts`

**Interfaces:**
- Produces: `makeGenericParser(options: { storeId: StoreId; preferredRunners: RunnerId[] }): RetailerParser` with `inspection: 'uninspected'`; `listingUrls` always `'discover'`; `pageUrl` → `nextPageFromLinks`; `parseListing` tries `productsFromJsonLd`, then `productsFromEmbeddedJson` over every JSON script, then `productsFromDom`, returning the first non-empty result; `parseProduct` → `detailFromJsonLd`.
- Produces the four modules, each one line of configuration plus a comment that the store was not inspected: Zalando and Boozt prefer `['cloudflare', 'browser-use', 'agent-browser']`; Carlings and Lindex prefer `['obscura', 'agent-browser', 'cloudflare']`.
- Produces: `PARSERS: Record<StoreId, RetailerParser>`; `STRUCTURED_SCHEMA` (the JSON schema of a `RawProduct[]` for structured runners); a shared `structuredPrompt` text asking for the products visible on the page as that schema, in SEK, with absolute links.

- [ ] **Step 1: Write the failing tests** — the generic parser reads the JSON-LD fixture; reads the embedded-JSON fixture when there is no JSON-LD; returns an empty list for a page with neither; `PARSERS` has all seven stores; the three inspected stores say `inspected` and the four others `uninspected`; every parser's `preferredRunners` is non-empty and contains only known runner ids; no parser module contains the word `stealth`.
- [ ] **Step 2–5:** as before. Commit `feat(parsers): add a generic parser for stores not yet inspected`, `feat(parsers): register all seven stores`.

---

### Task 12: The crawl loop

**Files:**
- Create: `packages/parsers/src/crawl.ts`
- Test: `packages/parsers/src/crawl.test.ts`

**Interfaces:**

```ts
interface CrawlDeps {
  loadRobots(origin: string): Promise<{ kind: 'rules'; text: string } | { kind: 'none' } | { kind: 'unavailable'; reason: string }>;
  sleep(ms: number): Promise<void>;
  now(): Date;
}
interface CrawlLimits { delayMs: number; pagesPerListing: number; maxPages: number; timeoutMs: number }
type CrawlOutcome =
  | { status: 'done'; products: ProductItem[]; pagesDone: number; dropped: number; message: string }
  | { status: 'blocked' | 'failed'; products: ProductItem[]; pagesDone: number; dropped: number; message: string };

crawlStore(input: {
  parser: RetailerParser; runner: BrowserRunner; department: Department; limits: CrawlLimits; deps: CrawlDeps;
  onProgress(progress: { pagesDone: number; itemsFound: number }): void; signal?: AbortSignal;
}): Promise<CrawlOutcome>

readProductDetails(input: { parser; runner; products: ProductItem[]; limits; deps; signal? }):
  Promise<{ details: { id: string; sizes: string[]; inStock: boolean; gtin: string | null }[]; message: string; status: 'done' | 'blocked' | 'failed' }>

defaultLimits(depth: CrawlDepth, env: Record<string, string | undefined>): CrawlLimits
realLoadRobots(fetchImpl: typeof fetch): CrawlDeps['loadRobots']
```

Behaviour of `crawlStore`, in order:

1. Load `robots.txt` for the store's origin. `unavailable` (network error or a 5xx) ends the crawl as `blocked` with `robots.txt could not be read (<reason>), so nothing was crawled.` A 404 is `none` and allows everything.
2. For each category in `CATEGORIES` order: take `listingUrls`. When it is `'discover'`, fetch the store's entry page once (kept for the other categories) and use `discoverListingUrls`.
3. For each listing, up to `pagesPerListing` pages: check the allowlist and robots (a disallowed page is skipped and counted in the final message), wait the delay (the larger of `delayMs` and the robots `Crawl-delay`) before every request after the first, fetch, run `detectBlock`. A block ends the whole crawl as `blocked` with that reason, keeping what was already read. Otherwise parse, normalise with `toProductItems`, report progress, and ask `pageUrl` for the next page; `null` ends that listing.
4. A runner with only structured mode is asked for `STRUCTURED_SCHEMA` instead of HTML; its answer is validated as `RawProduct[]` before normalising, and block detection is skipped for it.
5. A `RunnerError` on the first page ends the crawl as `failed` with the runner's message; on a later page it ends it as `failed` but keeps the products.
6. `maxPages` caps the total number of requests in one crawl, entry page included.
7. At the end: no products from pages that loaded normally → `failed` with `The pages loaded, but no products could be read from them. The store's layout may have changed.`; otherwise `done` with `Read <n> products from <p> pages.` plus, when relevant, `<d> entries were skipped as incomplete.` and `<k> pages were skipped because robots.txt disallows them.`
8. An aborted signal ends it as `failed` with `Stopped.` before the next request.

`defaultLimits`: `pagesPerListing` from `PAGES_PER_LISTING`; `delayMs` 3000, raised but never lowered below 1000 by `STILINDEX_CRAWL_DELAY_MS`; `maxPages` 12 / 30 / 80 for shallow / normal / deep; `timeoutMs` 45 000.

- [ ] **Step 1: Write the failing tests**, with a fake runner that maps URLs to canned pages and a fake parser built on the generic fixtures. They must cover: the happy path counts and message; a challenge page with status 200 on the second request gives `blocked` and keeps the first page's products; `robots.txt` unavailable gives `blocked` with zero requests to the store; a disallowed listing is skipped and mentioned; the delay is slept between requests and not before the first; a robots `Crawl-delay: 5` overrides a 3 s delay; `maxPages` stops the crawl; pages that load but parse to nothing give the `failed` message above, distinct from `blocked`; a `RunnerError('timeout')` on the first page gives `failed` with its message; an off-host `pageUrl` result is refused, not fetched; an abort stops before the next request; duplicate products across pages appear once; a structured-only runner whose answer is not an array gives `failed`.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the whole suite, typecheck, lint.**
- [ ] **Step 5: Commit** — `feat(parsers): add the honest crawl loop`, `feat(parsers): read product details for a look`.

---

### Task 13: The worker

**Files:**
- Create: `apps/worker/package.json` (`@stilindex/worker`; depends on `@stilindex/core`, `@stilindex/db`, `@stilindex/parsers`, `agent-browser`, `tsx`), `tsconfig.json`, `src/env.ts`, `src/log.ts`, `src/loop.ts`, `src/main.ts`
- Create: `workers/browser-use/extract.py`, `.env.example`
- Modify: root `package.json` (scripts `worker` and `dev:all`), `vitest.config.ts` (add `apps/worker`)
- Test: `apps/worker/src/loop.test.ts`, `apps/worker/src/log.test.ts`

**Interfaces:**
- `readEnv(env): WorkerEnv` — typed, validated settings: crawl delay, Cloudflare credentials, model keys, `AGENT_BROWSER_EXECUTABLE_PATH`, `OBSCURA_BIN` (default `obscura`), `UV_BIN` (default `uv`). Unknown or malformed values fall back to defaults with a logged warning naming the variable, never its value.
- `log(level: 'info' | 'warn' | 'error', message: string, fields?: Record<string, string | number | boolean | null>): void` — one JSON line on stdout with `time`, `level`, `message` and the fields. A field whose name contains `key`, `token`, `secret` or `password` is written as `"[redacted]"`.
- `processNextJob(deps: { db: Db; runners: BrowserRunner[]; statuses: RunnerStatus[]; parsers: Record<StoreId, RetailerParser>; crawlDeps: CrawlDeps; env: WorkerEnv; signal?: AbortSignal }): Promise<'idle' | 'processed'>` — claims one job and runs it to an outcome: listing jobs through `crawlStore`, then `replaceStoreCrawl` only when the outcome is `done` (a blocked or failed crawl leaves the store's previous crawl in place); detail jobs through `readProductDetails` then `applyProductDetails`. No runner available → the job fails with `No browser backend is available. <the first preferred runner's reason>`. Any unexpected exception → the job fails with `Unexpected error: <message>` and the function returns normally.
- `main.ts`: reads env, opens the database, detects runners, then loops: heartbeat with runner statuses every 5 s, `failStaleJobs(db, 15_000)` at start, `processNextJob`, 1 s idle wait. On SIGINT or SIGTERM it aborts the running crawl, marks its job failed with `The crawl worker was stopped.`, closes the database and exits 0.
- `extract.py`: a `uv` script with inline dependency metadata. Arguments `--url`, `--schema`, `--prompt`. Always a local headless browser and an explicitly chosen model from whichever of `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY` is set; exits with `{"ok": false, "error": …}` when none is, and never uses the hosted browser or model. Prints `{"ok": true, "data": …}`.
- `.env.example`: `STILINDEX_CRAWL_DELAY_MS=`, `AGENT_BROWSER_EXECUTABLE_PATH=`, `CLOUDFLARE_ACCOUNT_ID=`, `CLOUDFLARE_API_TOKEN=`, `OPENAI_API_KEY=`, `ANTHROPIC_API_KEY=`, `GOOGLE_API_KEY=`, `FAL_KEY=`, each with a one-line comment.
- Root scripts: `worker` → `pnpm --filter @stilindex/worker start` (`tsx --env-file-if-exists=../../.env src/main.ts`); `dev:all` runs the web app and the worker together.

- [ ] **Step 1: Read the browser-use quickstart and model pages** before writing `extract.py`; follow them over this plan.
- [ ] **Step 2: Write the failing tests** for `processNextJob` with an in-memory database, a fake runner and the generic fixtures: a listing job ends `done`, the store's products are in the catalog and the catalog mode is `live`; a blocked crawl ends `blocked` with its reason and leaves earlier crawled rows untouched; no available runner fails the job with the reason; a runner that throws a plain `Error` fails the job and the next call still processes the next job; a detail job updates sizes and `detailFetchedAt`; an empty queue returns `idle`; a job for a store whose parser has no listings for the department ends `done` with `This store has nothing in that department.` For `log`: fields named `apiToken`, `OPENAI_API_KEY` and `password` are redacted, and the line is valid JSON.
- [ ] **Step 3: Run and see them fail.**
- [ ] **Step 4: Implement.** If pnpm asks to approve `agent-browser`'s install script, show the user what it does and ask before approving.
- [ ] **Step 5: Run the whole suite, typecheck, lint.** Start the worker once with `pnpm worker` and confirm it logs its runner statuses and idles; stop it with Ctrl-C and confirm exit code 0.
- [ ] **Step 6: Commit** — `feat(worker): add settings and structured logging`, `feat(worker): process crawl and detail jobs`, `feat(worker): run the job loop with heartbeat and clean shutdown`, `feat(worker): add the browser-use extraction script`, `chore: document environment variables`.

---

### Task 14: Crawl panel

**Files:**
- Create: `apps/web/app/api/crawl/route.ts`, `apps/web/app/api/crawl/reset/route.ts`, `apps/web/app/crawl/page.tsx`, `apps/web/components/crawl/CrawlPanel.tsx`, `apps/web/lib/server/crawl.ts`
- Modify: `apps/web/components/shell/Header.tsx` (nav link "Stores"), `apps/web/package.json` (depends on `@stilindex/parsers`)
- Test: `apps/web/app/api/crawl/crawl.test.ts`, `apps/web/lib/server/crawl.test.ts`

**Interfaces:**
- `crawlStatus(ctx: Context, now?: Date): CrawlStatus` in `lib/server/crawl.ts`:

```ts
interface CrawlStatus {
  mode: 'sample' | 'live';
  worker: { online: boolean; runners: RunnerStatus[] };
  active: boolean;
  stores: {
    storeId: StoreId; name: string; inspection: 'inspected' | 'uninspected';
    preferredRunners: RunnerId[]; runner: RunnerId | null;     // the runner a crawl would use now
    job: CrawlJob | null; crawledCount: number; lastCrawledAt: string | null;
  }[];
}
```

- `GET /api/crawl` → `CrawlStatus` (reads `req.url`).
- `POST /api/crawl` with `{ storeId, depth }` → 202 `{ job, created }`; the department is the active profile's. 400 for an unknown store or depth.
- `POST /api/crawl/reset` → 204 after `deleteCrawled`; 409 `crawl_active` with `A crawl is running. Wait for it to finish before resetting.` while any job is queued or running.

The panel (`/crawl`, client component fed by the server render and then by polling `GET /api/crawl` every 2 s while `active`, every 15 s otherwise, paused when the page is hidden):

- A line on top: worker online or `The crawl worker is not running. Start it with "pnpm worker". Requests wait in the queue until it starts.`; then one chip per runner with its availability and, when unavailable, its reason.
- One row per store: name, `inspected` or `not inspected yet` label, the runner a crawl would use (or `no backend available`), the last job's status with pages and products counted, its message in full, when the store was last crawled and how many products it has, a depth select (Shallow: 1 page per category; Normal: 3; Deep: 8) and a Crawl button. While that store's job is queued or running the button is disabled and reads `Queued` or `Crawling… <pages> pages, <products> products`.
- `blocked` and `failed` are shown in words with their message, in the warning colour plus an icon with a text alternative; never colour alone.
- A paragraph stating: crawls read public listing pages one at a time, follow each store's robots.txt, and stop if a store refuses; you are responsible for respecting each store's terms.
- "Reset to samples" with a confirm step (`Delete crawled products` / `Keep`), disabled while a crawl is active.
- Status changes are announced through one polite live region.

- [ ] **Step 1: Retrieve guides** — `responsive-table`, `progress`, `accessibility` (already distilled in plan A's notes; re-read the table and live-region rules).
- [ ] **Step 2: Write the failing tests** — `crawlStatus` on a fresh database: sample mode, worker offline, seven stores, three `inspected`, no jobs; after `beat` with agent-browser available, each store's `runner` follows its preferences; after `replaceStoreCrawl`, that store's count and mode `live`. Routes: POST enqueues and a second POST returns `created: false`; unknown store → 400; reset → 204 and sample mode; reset while a job is queued → 409 `crawl_active` and nothing deleted; a cross-site POST is refused by the guard (call `refusalFor` with the request's headers).
- [ ] **Step 3: Run and see them fail.**
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run the whole suite, typecheck, lint, build.**
- [ ] **Step 6: Verify in a browser with the pane visible** — with no worker: the offline line shows, Crawl queues a job that stays `Queued`. Start the worker with no backend configured for a store: the job fails with the "No browser backend" reason. No horizontal page scroll at 375 px; keyboard reaches every control.
- [ ] **Step 7: Commit** — `feat(web): report crawl status`, `feat(web): add crawl request and reset routes`, `feat(web): add the stores panel`.

---

### Task 15: Sizes and stock on request

**Files:**
- Create: `apps/web/app/api/looks/detail/route.ts`, `apps/web/components/look/CheckStockButton.tsx`
- Modify: `apps/web/app/look/page.tsx`, `apps/web/components/look/OfferMatrix.tsx` (show sizes when known)
- Test: `apps/web/app/api/looks/detail/detail.test.ts`

**Interfaces:**
- `POST /api/looks/detail` with `{ pieceIds }` (same validation as the completion route) → 202 `{ jobs: CrawlJob[], skipped: number }`. Product pieces from the live catalog are grouped by store into one detail job each (at most five ids per job). Sample and owned pieces are skipped and counted. In sample mode it answers 409 `sample_mode` with `Sizes and stock can be checked once a store has been crawled.`
- The button sits in the look header, hidden in sample mode. After a click it reads `Checking <n> products…`, polls `GET /api/crawl` until those jobs finish, then refreshes the page and announces the result (`Sizes and stock updated.` or the job's message).
- The matrix shows the sizes of the look's own pieces once known, and its stock word changes from `listed` to `in stock` or `sold out`.

- [ ] **Step 1: Write the failing tests** — crawled pieces from two stores give two jobs; owned and unknown ids are skipped and counted; sample mode gives 409; more than five ids is a 400.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the whole suite, typecheck, lint, build.**
- [ ] **Step 5: Commit** — `feat(web): queue a sizes and stock check for a look`, `feat(web): show sizes and confirmed stock in the matrix`.

---

### Task 16: Live check and final verification

**Files:**
- Modify: only what the checks show to be wrong.
- Create: `docs/crawl-status.md` — a dated table of what was and was not verified live, per store and per runner.

- [ ] **Step 1: Full automated pass** — `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm vitest run && pnpm --filter @stilindex/web build`, every command exits 0.

- [ ] **Step 2: Live check of the three inspected stores**, with agent-browser driving the Chrome already installed here (`AGENT_BROWSER_EXECUTABLE_PATH`), depth shallow, one store at a time through the real app and worker. Before starting, tell the user which stores and roughly how many pages (at most 12 per store). For each of H&M, Kappahl and Gina Tricot record: outcome, pages, products, anything dropped, and whether the products look right in Browse, in a look and in the matrix. A refusal ends that store's check and is recorded as such.

- [ ] **Step 3: What is not checked here**, written into `docs/crawl-status.md` and the final report: Zalando, Boozt, Carlings and Lindex (not reachable from this environment; generic parser, uninspected); Obscura (not installed); Cloudflare Browser Run and browser-use (only if the user has put credentials in `.env`, and with the expected cost stated first); paging beyond page 1 for Kappahl and Gina Tricot; reduced-price markup for H&M and Gina Tricot; women's listings for H&M and Kappahl.

- [ ] **Step 4: Walk the Review Focus list in the running app** — stop the worker mid-crawl and restart it: the job ends failed, not running; click Crawl twice quickly: one job; reset during a crawl: refused; a store with no available backend: a clear reason.

- [ ] **Step 5: Look pages after a crawl** — sample products are gone from every page, the header reads `Live · n of 7 stores`, prices and links are the store's own, "Go to Store" opens the product page, the try-on button is still absent (plan C), "Reset to samples" brings the samples back.

- [ ] **Step 6: Commit** — fixes one per concern, then `docs: record what the crawl was verified against`.
