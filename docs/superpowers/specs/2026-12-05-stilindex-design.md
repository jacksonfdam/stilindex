# STILINDEX — Design

Date: 2026-12-05
Status: approved 2026-12-05

## 1. Intent

STILINDEX is a local-first, open-source shopping tool for Swedish fashion
retail. A person describes their style once (fit, aesthetic, palette, things
they refuse to wear, budget in SEK). The tool shows products and complete
looks from seven Swedish stores, says what each look costs and whether it fits
the budget, shows where each piece is sold and what the alternatives cost in
the other stores, and lets the person mix freely: trousers from Zalando with a
shirt from H&M. A look can be previewed on the person's own photo using their
own generation API key.

It is shopping-first. It is not a digital wardrobe app: no closet management,
no purchase import, no outfit calendar, no style statistics. The one thing it
borrows from that category is letting a person mark a few clothes they already
own so a look can be built around them and the budget goes to what is missing.

It is run by the person who uses it: clone the repository, run one script, and
the app and its crawl worker start on their own machine. A small landing page
on Vercel explains the project, shows the run command, and links to GitHub.

Why local-first: crawling needs browser binaries and long-lived processes that
do not fit a hosted function, and a self-run tool keeps the user's photo, key
and profile on their own machine.

## 2. Goals, non-goals, anti-goals

### Goals

- Opens on bundled sample looks with no setup beyond the run script.
- Crawls a store only when the user asks, per store, with visible progress and
  a clear reason when a store refuses.
- One `RetailerParser` interface, seven retailer modules, four interchangeable
  browser backends.
- Products can be browsed on their own, as rows of cards per category.
- Suggested looks respect the saved profile: exclusions are hard filters,
  fit/style/palette drive ranking, and suggestions stay inside the budget.
- Any look can mix stores, and the person can build one by hand: put any
  product in any slot, lock pieces, and let the tool complete the rest.
- Every look shows its total and a budget verdict: inside the range, or over
  by how much.
- A PriceRunner-style matrix per look: piece by store, with price, stock and
  an outbound link, including cheaper alternatives in the other stores.
- Swap one piece while the rest of the look stays locked.
- A few owned clothes can be added and used in a look at no cost.
- Bring-your-own-key try-on that shows the whole look, shoes and bag included,
  on the person's photo, with an optional orbitable 3D version.
- Two ways to start: a native script, and Docker Compose.

### Non-goals (first version)

- Accounts, multi-user, cloud sync, hosted crawling.
- Affiliate tracking. Outbound links are plain product URLs. Parsers keep an
  optional `toOutboundUrl` hook so tracking can be added later.
- Saving or sharing looks. Looks are derived from catalog plus profile.
- Wardrobe management: importing purchases from store accounts or email,
  organising a closet, statistics, calendars, sharing.
- Light theme.
- More than one try-on provider. The provider interface exists; only fal.ai is
  implemented.
- Image-based understanding of garments (logo size, print detection).
- Scheduled or background crawling.

### Anti-goals (these make it a failure even if it runs)

- Any bot-detection evasion: no stealth builds or flags, no fingerprint
  spoofing, no proxy rotation, no CAPTCHA handling.
- Silent failure: a store that refuses a crawl must be shown as refused, never
  as "0 products".
- Sample data that could be mistaken for real offers.
- The API key or the user's photo written to disk, to the database, or to logs.
- A first run that fails because a store or a browser binary is unavailable.

## 3. Constraints

- Everything written is English: code, docs, commits, UI.
- Microcommits; commits carry no assistant attribution.
- Node.js 22 or later (required by `agent-browser`), pnpm workspace.
- Next.js 16 (App Router), React 19 pinned below 19.4 (the upper bound of
  `@react-three/fiber` 9), TypeScript, Tailwind CSS, shadcn/ui, Motion
  (Framer Motion), `@react-three/fiber` 9 and `@react-three/drei` 10.
- Vercel hosts only `apps/landing`.
- The app and worker listen on `127.0.0.1` only.
- Prices are SEK throughout.

## 4. Approaches considered

**A. One process.** The Next.js app's API routes launch the browser backends
directly. Fewest parts, but a crawl takes minutes and dies whenever the app
restarts, and per-store progress is awkward to report.

**B. App plus a small worker with a local database file between them.** The
app writes a crawl job into a table, the worker claims it, runs the parser on
an available backend and writes products back. A crawl survives app reloads,
each store fails alone, and progress is a row the UI can read.

**C. Docker Compose with the binaries baked in.** One command and nobody
installs Python or Rust locally, but it needs Docker, a large first build, and
headless browsers in containers are refused by stores more often.

**Chosen: B as the architecture, C as a second way to start it.** The user
picked both. The native script is the primary path; Compose wraps the same two
processes.

## 5. Architecture

```
┌────────────────────┐   crawl_jobs, products, profiles   ┌──────────────────┐
│ apps/web (Next.js) │ ◄──────── SQLite file ───────────► │ apps/worker (TS) │
│  UI + API routes   │            data/stilindex.db       │  job loop        │
└─────────┬──────────┘                                    └────────┬─────────┘
          │ try-on proxy (key in header only)                      │ spawns / calls
          ▼                                                        ▼
       fal.ai                              agent-browser · obscura · browser-use (py)
                                           · Cloudflare Browser Run (REST)
```

### Repository layout

```
apps/
  web/                 Next.js product app (local)
  landing/             Next.js landing page (Vercel)
  worker/              crawl worker process
packages/
  core/                schemas, types, price/tag normalisation, outfit engine
  parsers/             RetailerParser interface, runners, seven retailer modules
  db/                  SQLite access: products, crawl jobs, profiles
workers/
  browser-use/         thin Python script, called by the worker
data/
  sample-catalog.json  bundled sample products
  stilindex.db         created at first run, git-ignored
docker/                Dockerfile(s)
docker-compose.yml
run.sh
docs/
```

### Data contracts (`packages/core`)

All four are Zod schemas with inferred TypeScript types, so API boundaries and
parser output are validated with the same definitions.

```ts
type Category = 'top' | 'outerwear' | 'bottom' | 'footwear' | 'accessory';
type StoreId = 'zalando' | 'boozt' | 'lindex' | 'ginatricot' | 'carlings' | 'kappahl' | 'hm';
type Department = 'men' | 'women' | 'all';

interface ProductItem {
  id: string;                 // `${storeId}:${store sku or url hash}`, stable across crawls
  storeId: StoreId;
  storeName: string;
  storeLogo: string;          // path to a local monogram SVG we draw, not a retailer logo file
  title: string;
  brand: string;
  category: Category;
  department: Department;
  priceSEK: number;
  originalPriceSEK: number | null;
  discountPercent: number | null;   // derived, never parsed
  inStock: boolean;
  sizes: string[];            // empty until the product page has been read
  imageUrl: string;
  productUrl: string;
  fitTags: string[];
  colorTags: string[];
  styleTags: string[];
  gtin: string | null;        // matches the same item across stores; null until the product page has been read
  source: 'sample' | 'crawl';
  fetchedAt: string;          // ISO timestamp of the listing crawl
  detailFetchedAt: string | null;   // ISO timestamp of the product-page read, if any
}

interface StyleProfile {
  id: string;
  name: string;
  department: Department;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  proportions: string;                 // free text, shown to the user, not used for ranking
  trouserCuts: string[];               // wide-leg, baggy, loose ...
  topFits: string[];                   // oversized, boxy, regular ...
  styleTags: string[];
  palette: string[];                   // colour names from a fixed vocabulary
  exclusions: string[];                // one phrase per rule, e.g. "skinny jeans"
  budgetMinSEK: number;
  budgetMaxSEK: number;
}

interface OwnedItem {
  id: string;                          // `owned:${uuid}`
  title: string;
  category: Category;
  colorTags: string[];
  fitTags: string[];
  styleTags: string[];
  imagePath: string;                   // the user's own photo of the garment, kept in data/owned/
}

type LookPiece =
  | { kind: 'product'; item: ProductItem; locked: boolean }
  | { kind: 'owned'; item: OwnedItem; locked: true };      // counts as 0 kr

interface OutfitLook {
  id: string;                          // deterministic hash of the piece ids
  title: string;
  origin: 'suggested' | 'built';       // made by the engine, or assembled by the user
  pieces: Partial<Record<Category, LookPiece>>;   // a suggested look has top, bottom, footwear
  totalSEK: number;                    // sum of product pieces only
  budget: { status: 'under' | 'within' | 'over'; deltaSEK: number };
  score: number;
  matchReasons: string[];              // short, human-readable
  alternatives: Record<string, StoreOffer[]>;       // keyed by piece id
}

interface StoreOffer {
  storeId: StoreId;
  product: ProductItem;
  match: 'same' | 'similar';
}
```

`ProductItem` adds `storeId`, `department`, `styleTags`, `gtin`, `source` and
`fetchedAt` to the fields in the brief. They are needed for matching, sample
labelling and staleness.

## 6. Crawling

### Honest crawling rules

These apply to every backend and are enforced in the base runner, not in each
parser.

- No stealth flag, stealth build, or cloud stealth browser is ever used. A
  unit test asserts no runner command line contains a stealth option.
- `robots.txt` is fetched for the store before a crawl. Disallowed paths are
  skipped and reported.
- One page at a time per store, with a fixed delay between pages and a page cap
  per category. Defaults are conservative and configurable.
- Only hosts on the retailer allowlist can be requested. This also keeps
  the crawl API from being used to fetch arbitrary URLs.
- A challenge page, 403 or 429 ends that store's job with status `blocked` and
  the reason. Nothing retries around it.

Neither the stores' terms nor their `robots.txt` files have been reviewed as
part of this design. The README states that the person running a crawl is
responsible for respecting each store's terms.

### Runner interface (`packages/parsers`)

```ts
interface BrowserRunner {
  id: 'agent-browser' | 'obscura' | 'browser-use' | 'cloudflare';
  capabilities: { html: boolean; structured: boolean };
  detect(): Promise<{ available: boolean; reason?: string; version?: string }>;
  fetchHtml?(url: string, opts: FetchOpts): Promise<PageResult>;
  extractStructured?(url: string, schema: JsonSchema, prompt: string): Promise<unknown>;
}

interface RetailerParser {
  storeId: StoreId;
  storeName: string;
  baseUrl: string;
  preferredRunners: BrowserRunner['id'][];        // in order
  listingUrls(department: Department, category: Category): string[];
  parseListing(page: PageResult): RawProduct[];   // pure, fixture-tested
  parseProduct?(page: PageResult): Partial<RawProduct>;   // sizes, stock, GTIN; pure, fixture-tested
  structuredPrompt?: string;                      // for structured-only runners
  normalize(raw: RawProduct): ProductItem;        // shared helpers do most of this
  toOutboundUrl?(productUrl: string): string;
}
```

Two extraction modes:

- **HTML mode** (deterministic). The runner returns rendered HTML; the parser's
  pure `parseListing` reads embedded JSON (JSON-LD, hydration state) first and
  falls back to selectors. This is the default and the only mode that is
  fixture-tested.
- **Structured mode** (model-driven). The runner is given the `RawProduct`
  JSON schema and a prompt and returns JSON. Used when HTML mode yields nothing
  or the only available runner is structured-only.

| Runner | How the worker drives it | Mode | Needs |
|---|---|---|---|
| `agent-browser` | CLI as an npm dependency: `open`, then page HTML via `eval`, with `--json` and a named `--session`, closed after each job | HTML | `agent-browser install` (Chrome for Testing) |
| `obscura` | `obscura fetch <url> --dump html` (no stealth build) | HTML | binary on `PATH`, installed by the user |
| `cloudflare` | REST `…/browser-run/content` for HTML, `…/browser-run/json` with a `response_format` schema for structured | both | account id and a token with "Browser Run - Edit" in `.env` |
| `browser-use` | Python script in `workers/browser-use`, run with `uv`, explicit local Chromium and an explicit model, JSON on stdout | structured | Python 3.11+, `uv`, an LLM key in `.env` |

Facts that shaped this, checked on 2026-12-05:

- `browser-use` always needs a language model, and its defaults point at its
  own cloud browser and model. The script must set a local browser and a model
  explicitly. It is therefore off until the user supplies a model key.
- Cloudflare's `/json` endpoint also consumes Workers AI usage. Its free tier
  allows one quick-action request per ten seconds; the runner honours
  `Retry-After`.
- Obscura is distributed as release tarballs from a personal GitHub account,
  with no package-manager install. The run script does not download it. The
  README documents installing a pinned version and verifying its checksum.

Child processes are spawned with argument arrays, never through a shell.

### Retailer modules

All seven modules exist and are registered. Preferred runners follow the
brief; H&M was added later by the user as an example of mixing stores:

| Store | Preferred runners | Level in first version |
|---|---|---|
| Zalando | cloudflare, browser-use, agent-browser | full: listing parser plus fixture tests |
| Boozt | cloudflare, browser-use, agent-browser | full |
| Carlings | obscura, agent-browser | full |
| Lindex | obscura, agent-browser | generic extractor only, marked experimental |
| Gina Tricot | obscura, agent-browser | generic extractor only, marked experimental |
| Kappahl | obscura, agent-browser | generic extractor only, marked experimental |
| H&M | cloudflare, agent-browser | generic extractor only, marked experimental |

The generic extractor reads schema.org `Product` and `ItemList` JSON-LD. A
store's job falls back along `preferredRunners` to the first runner that
`detect()` reports available.

Entry points from the brief, used as each module's `baseUrl`:

- Zalando: `https://www.zalando.se/man-home/`
- Boozt: `https://www.boozt.com/se/en`
- Lindex: `https://www.lindex.com/se`
- Gina Tricot: `https://www.ginatricot.com/se`
- Carlings: `https://carlings.com/se`
- Kappahl: `https://www.kappahl.com/sv-se`
- H&M: the Swedish storefront; the exact entry URL was not given and is
  confirmed during the live structure check

### Crawl scope

- **Listing first.** A store crawl reads listing pages only. That gives title,
  brand, price, image and product URL. From a listing, `sizes` is empty,
  `gtin` is null, and `inStock` is true unless the card is marked sold out.
- **Detail on request.** A look has a "Check sizes and stock" action. It queues
  one `detail` job that reads the product pages of that look's pieces (five at
  most) through `parseProduct` and fills `sizes`, `inStock` and `gtin`. Until
  then the matrix shows stock as "listed" rather than "in stock", and
  cross-store matching uses brand plus normalised title.
- **Independent of the profile.** A crawl covers every category for the chosen
  department so the catalog serves any profile. The Crawl button takes a depth
  (pages per listing: shallow, normal, deep). When the profile leaves too few
  candidates in a slot, the feed says which slot is thin and suggests a deeper
  crawl instead of returning weak looks.

Fixtures are small hand-written HTML files that mirror each store's structure
with invented products. Captured retailer pages are not committed.

Risk the builder must surface rather than hide: if a store refuses every honest
runner during development, its parser cannot be verified against the live
site. It then ships marked `unverified` in the crawl panel and the README.

### Normalisation (`packages/core`)

- Price parsing for Swedish formats (`1 299 kr`, `1.299,00 kr`, `1299:-`).
- `discountPercent` computed from the two prices.
- Category mapping from store breadcrumbs and title keywords.
- `fitTags`, `colorTags`, `styleTags` derived from title and attributes with a
  Swedish and English keyword dictionary (`vida`/`wide`, `svart`/`black`).

### Jobs

`crawl_jobs` rows: `id, kind (listing | detail), storeId, department, depth,
productIds, status (queued | running | done | blocked | failed), runner,
pagesDone, itemsFound, message, startedAt, finishedAt`. The worker polls for
queued jobs, claims one per store, and updates the row as it goes. Products
are upserted by `id`; a successful listing crawl of a store replaces that
store's earlier crawled rows.

### Catalog mode

Sample and crawled products never appear together.

- **Sample**: no store has a completed crawl. Only sample rows are used.
- **Live**: at least one store has a completed crawl. Only crawled rows are
  used and every sample row is hidden. The header reads "Live · n of 7 stores".
  With one store crawled, looks are single-store and the matrix is sparse;
  that is shown as it is.

A "Reset to samples" action deletes crawled rows and returns to sample mode.

## 7. Outfit engine (`packages/core`)

Deterministic and rule-based, with no language model, so results are
explainable and testable.

1. **Filter.** Department, in stock, and exclusions. Each exclusion phrase is
   matched against title, brand, and tags, with a small synonym table
   (`skinny` also matches `slim fit`, `band tee` matches `band t-shirt`,
   `merch`).
2. **Score each item.** Palette match, style-tag overlap, fit match
   (`trouserCuts` for bottoms, `topFits` for tops and outerwear).
3. **Assemble.** Required slots are top, bottom and footwear; outerwear and
   accessory are added when budget allows. A beam search over the best
   candidates per slot keeps combinations whose total is within the budget
   range, scored by item scores plus cohesion (palette agreement and shared
   style tags). Each product appears in at most two returned looks.
4. **Offers.** For each piece, find the same item in other stores (GTIN when
   present, otherwise brand plus normalised title), then similar cheaper
   alternatives (same category, overlapping fit and colour tags).
5. **Swap.** For one slot, return ranked replacements that keep the look inside
   the budget with every other slot fixed.
6. **Complete.** Given any set of locked pieces (products the user picked, or
   owned items), fill the empty slots with the best candidates that keep the
   total inside the budget. Suggesting, swapping and completing are the same
   search with different slots locked.
7. **Budget verdict.** Every look carries `under`, `within` or `over` and the
   difference in SEK. The engine never suggests an `over` look. A look the
   user builds by hand may go over; it is shown as over, never blocked.

Owned items take a slot at 0 kr and are scored like products, so the engine
picks pieces that go with them.

Known limit, shown in the profile form: exclusions match text. "No large
logos" removes items whose text mentions a logo; it cannot see the garment.

## 8. Web app (`apps/web`)

Dark only. `#0A0A0C` page, `#141418` raised cards, 1px borders, monospace
prices, emerald for positive state and action, silver for secondary.

```
┌───────────────────────────────────────────────────────────────────────┐
│ STILINDEX    Catalog: SAMPLE · [Crawl stores]      [Profile] [Try-on key] │
├──────────────────┬────────────────────────────────────────────────────┤
│ PROFILE          │ LOOK 01 · Dark streetwear              2 847 kr     │
│ Department       │ [top] [outer] [bottom] [shoes] [accessory]          │
│ Fit: trousers,   │ Piece            Store       Price     Stock        │
│   tops           │ Boxy tee         Carlings    299 kr    ● in stock   │
│ Style tags       │   also at  Zalando 349 kr · Boozt 329 kr            │
│ Palette          │ Wide-leg jeans   Boozt       899 kr    ● in stock   │
│ Exclusions       │ [Swap piece]  [Go to Store ↗]   [Try on in 3D]      │
│ Budget min–max   ├────────────────────────────────────────────────────┤
│ [Save profile]   │ LOOK 02 · …                                         │
└──────────────────┴────────────────────────────────────────────────────┘
```

- **Feed** (`/`). Suggested looks for the active profile, each with its total
  and a budget chip ("Within budget", "320 kr over"). The profile panel is a
  sidebar on wide screens and a drawer on narrow ones.
- **Browse** (`/browse`). Products on their own: one horizontal row per
  category with previous and next arrows, filterable by store, price and the
  profile's tags. Each card is a light image tile (retailer photos are shot on
  white) on the dark page, then brand in bold capitals, title, colour, and the
  price in monospace; a reduced price shows the old price struck through and
  the new one highlighted. Each card has "Add to look" and "Go to Store ↗".

  ```
  ‹  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐  ›
     │  img   │ │  img   │ │  img   │ │  img   │
     └────────┘ └────────┘ └────────┘ └────────┘
     BRAND      BRAND      BRAND      BRAND
     Title      Title      Title      Title
     Black      Charcoal   Clear      Black
     598 kr     398 kr     249 149 kr 1 098 kr
     Zalando    H&M        Boozt      Carlings
  ```

- **Look builder.** A tray that stays in view on Feed, Browse and Look detail.
  It has one slot per category, a running total and a budget meter. "Add to
  look" puts a product in its slot; pieces can come from any mix of stores.
  Filled slots can be locked; "Complete the look" fills the empty ones. The
  tray opens as a full look with the matrix and the try-on button.

  ```
  YOUR LOOK   top: H&M 299 · bottom: Zalando 899 · shoes: — · outer: —
  1 198 kr of 2 500–4 000 kr  ▓▓▓▓░░░░░░  [Complete the look]  [Open]
  ```

- **Owned items.** A small panel in the builder: add a garment you own with a
  photo, a category and a colour. It can be dropped into its slot like a
  product and shows "owned · 0 kr". This is deliberately the only wardrobe
  feature.
- **Look detail** (`/look?pieces=<id>,<id>,…`). The full matrix: one row per
  piece, one column per store, each cell a price, stock dot and link, or a
  dash. Swap opens a list of replacements for that slot. The piece ids live in
  the URL, so a swapped look survives a reload and carries over to the studio
  without anything being saved. A piece id that no longer exists after a
  re-crawl is shown as "no longer listed".
- **Crawl panel.** One row per store: preferred runner, which runners are
  available, status, counts, last crawled time, and a Crawl button. Blocked and
  failed jobs show their reason.
- **Try-on studio** (`/studio`). See section 9.
- **Profiles.** Stored in SQLite, several allowed, one active. Seeded with one
  example profile matching the brief (dark streetwear, wide-leg, black and
  charcoal, no band tees, no large logos, no skinny jeans).

Sample data rules: sample products use invented brand names, carry a visible
SAMPLE label on every card and in the matrix, use placeholder garment art drawn
for this project, and link to the store's home page rather than a product page.

Store badges are text chips with a drawn monogram. Retailer logo files are not
bundled.

Crawled product images load directly from the store's own image host with
lazy loading; they are not copied or proxied.

API routes validate input with the shared Zod schemas and return typed errors.

## 9. Try-on studio

### Key handling

- The key is entered in a settings drawer and held in the browser only.
- Default: kept for the session (`sessionStorage`).
- Optional "remember on this device": the user sets a passphrase, the key is
  encrypted with AES-GCM using a key derived from the passphrase (Web Crypto),
  and the ciphertext goes to `localStorage`. The passphrase is asked once per
  session.
- Requests go browser to the local app's proxy route to the provider. The key
  travels only in the `Authorization` header. The proxy forwards it, never
  logs it, never stores it, and only allows the endpoints listed below.

### Pipeline (fal.ai)

1. The user uploads a full-body photo of themselves. Before the first run the
   studio states plainly that the photo and garment images are sent to fal.ai
   under the user's own account, that the photo must be their own or used with
   that person's consent, and the estimated cost of the run.
2. **Full look, one call.** The photo and the image of every piece in the look
   (top, outerwear, bottom, shoes, bag or other accessory) go to a
   multi-reference image-editing endpoint with a fixed prompt built from the
   pieces' categories. One image comes back: the person wearing the whole look.
   Dedicated try-on models were ruled out because the ones checked take one
   garment per call and do not handle shoes or bags.
   - Endpoints allowed by the proxy, selectable in the studio, all taking
     `prompt` plus `image_urls` and returning `images[].url`:
     `fal-ai/bytedance/seedream/v4/edit` (default; up to 10 input images),
     `fal-ai/nano-banana-2/edit`, `fal-ai/nano-banana-pro/edit`.
   - None of these has been run for this design. How faithfully each keeps the
     person's face and renders shoes and bags is unknown. The builder compares
     them during live verification and sets the default from the result.
   - A product piece is sent as its crawled `imageUrl`; the app does not
     download or store it. An owned piece is sent as the user's own photo of
     it. If the provider cannot fetch an image, the run fails naming that piece.
   - Try-on is disabled for sample looks, whose drawn art is not a garment
     photo: the button explains that a crawled look is needed.
3. **Result.** The studio shows the original photo and the dressed image side
   by side, with the pieces listed between them. The image can be downloaded.
4. **Optional 3D.** "View in 3D" sends the dressed image to `fal-ai/trellis-2`
   (`image_url` in, GLB at `model_glb.url`) and loads the GLB in the viewport.
   It is a separate, separately priced step the user chooses.

Each step reports its own state; a failure names the step and keeps earlier
results. The photo is held in memory and uploaded to the provider's storage;
the app does not write it to disk.

```ts
interface TryOnProvider {
  id: string;
  allowedEndpoints: string[];
  dressFullLook(person: ImageRef, pieces: { image: ImageRef; category: Category }[]): Promise<ImageRef>;
  toModel(image: ImageRef): Promise<{ glbUrl: string }>;
  estimateCostUSD(step: 'look' | 'model'): number;
}
```

### Viewport

React Three Fiber canvas with orbit and zoom controls, a ground shadow, and a
lighting toggle (studio, soft, dramatic) built from local lights so it works
offline. With no key or no result, the stage shows a neutral procedural
mannequin so the controls can be tried.

Honest limits, stated in the studio: the dressed image is generated, so fit,
length and colour are an impression, not a measurement. The 3D model is
reconstructed from that single generated image. It shows silhouette and proportion; the back is inferred and
it is not a cloth simulation.

## 10. Running it

- **`./run.sh`** checks Node and pnpm, installs dependencies, downloads Chrome
  for `agent-browser` on first run (skipped when `STILINDEX_SKIP_BROWSER=1`),
  creates the database and seeds samples, then starts the app and the worker
  and prints the local URL. It reports which optional runners were detected
  and how to add the missing ones.
- **`docker compose up`** runs the same two processes with Chrome baked in.
  `docker compose --profile full up` also builds in `browser-use` and a pinned,
  checksum-verified Obscura.
- `.env.example` documents the optional Cloudflare and model credentials.
  Nothing in `.env` is required to open the app.

## 11. Landing page (`apps/landing`)

A single static page in the same visual language: what STILINDEX is, three
feature blocks (profile, comparison, try-on), the run commands with copy
buttons, the honest-crawling statement, and a link to the GitHub repository.
The repository URL is one constant. Deployed to Vercel with `apps/landing` as
the project root. Deployment is a separate step the user triggers.

## 12. Errors and observability

- Every crawl outcome is a job row with a status and message; the crawl panel
  is the primary view of it.
- The worker writes structured logs to stdout with job id and store id.
- The app keeps working when the worker is not running: the crawl panel says
  the worker is offline and jobs stay queued.
- A missing runner, missing credentials, a blocked store and a parser that
  found nothing are four distinct messages.

## 13. Testing

- `packages/core`: price parsing, tag derivation, exclusion matching, scoring,
  assembly within budget, swap, cross-store matching.
- `packages/parsers`: each full parser against its fixtures; runner command
  construction, including the no-stealth assertion; host allowlist; robots
  handling; runner fallback order.
- `packages/db`: job lifecycle and product upsert.
- `apps/web`: API route validation; key vault encrypt and decrypt round trip;
  proxy endpoint allowlist.
- A final manual pass in a real browser over feed, swap, crawl panel and
  studio.

### Live verification during the build

- **Stores.** The builder may load a few pages of each of the seven stores, with
  honest runners only, to learn page structure and check each parser. Any
  refusal ends the attempt for that store, which is then marked `unverified`.
  The first version is acceptable with unverified stores as long as each is
  labelled as such.
- **Providers.** The user places their own test keys in a local, git-ignored
  `.env` (`FAL_KEY`, the Cloudflare account id and token, and a model key for
  `browser-use`). The builder runs the real try-on pipeline and the Cloudflare
  and `browser-use` runners against them, never prints or commits the values,
  and states the expected cost before any paid call. Anything whose key is
  absent is built against mocks and reported as not verified live. `FAL_KEY`
  in `.env` is read only by a verification script; the app itself still takes
  the key from the browser.
- **Repository URL.** A placeholder constant in `apps/landing` until the user
  supplies the real one.

## 14. Build order

Each phase ends in working software.

1. Workspace, `core` schemas, `db`, sample catalog.
2. Outfit engine, then the web app on sample data: profile, feed with budget
   verdicts, browse rows, look builder, matrix, swap, owned items.
3. Worker, runners, retailer modules, crawl panel.
4. Try-on studio: key vault, proxy, full-look image, optional 3D, viewport.
5. `run.sh`, Docker, README, landing page.

## 15. Decided by the user

- Runs locally; Vercel hosts only a landing page pointing at GitHub.
- Opens on sample looks; crawls only on request.
- Architecture B, with Docker Compose as a second start path.
- Stack, visual language, the six retailers, the four backends and the
  `ProductItem` fields as given in the brief.
- Shopping-first, not a wardrobe app: products and looks, what they cost,
  whether they fit the budget, alternatives in the other stores.
- A look can mix stores, for example trousers from Zalando and a shirt from
  H&M.
- Try-on shows the whole look on the person's photo, as in the reference
  screenshot: garments, shoes and bag in, one dressed image out.
- Products are shown as cards in rows: image tile, brand, title, colour,
  price, reduced price.
- Microcommits, English only, no assistant attribution.
- The builder may load a few live store pages to verify parsers.
- The user supplies provider test keys in a local `.env` for live verification.
- The landing page uses a placeholder repository URL for now.
- Work lands on `main`.

## 16. Calls made in this document (not yet confirmed)

- No stealth or evasion in any backend.
- `department` on the profile, default `men`.
- Profiles in SQLite; key in the browser only, with passphrase encryption when
  remembered.
- Try-on calls go through a local proxy route instead of straight from the
  browser.
- fal.ai as the only provider in the first version: a multi-reference image
  edit endpoint for the full look (default Seedream v4 edit, to be confirmed by
  comparison) and Trellis 2 for the optional 3D step.
- Outfit engine is rule-based, with no language model.
- Lindex, Gina Tricot and Kappahl ship on the generic extractor, marked
  experimental.
- Sample products use invented brands and drawn art; store badges are text
  chips, with no retailer logo files.
- The run script downloads Chrome for `agent-browser` but never Obscura;
  Obscura is baked only into the `full` Compose profile.
- MIT licence.
- Crawls read listing pages only; sizes, exact stock and GTIN come from a
  per-look "Check sizes and stock" action.
- Crawls ignore the profile and take a depth setting.
- Sample and crawled products are never mixed.
- A look's pieces live in its URL; nothing is saved.
- Try-on is disabled for sample looks and passes crawled image URLs straight to
  the provider.

- H&M is a seventh store, on the generic extractor. The user named it only as
  an example.
- The wardrobe screenshot is read narrowly: a small "owned items" panel that
  feeds looks at 0 kr, with no import from store accounts or email.
- A hand-built look may exceed the budget and is shown as over.
- The full-look image is the main try-on result; 3D is an optional second
  step on that image.
- Instalment pricing from the reference card is left out; it is not how the
  Swedish stores present prices.

This document is the complete source for the builder. Everything from the
original brief that still applies has been carried into it.

## 17. Left to the builder

- SQLite library, schema details and migration approach.
- Exact scoring weights, beam width, synonym and keyword tables.
- Polling versus server-sent events for crawl progress.
- Component breakdown, motion details, responsive breakpoints.
- Crawl delay and page-cap defaults.
- Log format and library.
