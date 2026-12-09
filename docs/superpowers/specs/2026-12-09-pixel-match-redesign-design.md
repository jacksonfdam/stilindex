# STILINDEX — Pixel-match redesign of all screens

Date: 2026-12-09
Status: Ready for approval (builder check done; all questions settled)
Owner: jacksonfdam

## Intent and why

Five new design mockups (Stitch) define a refreshed visual language for
STILINDEX. The goal is to make the live `apps/web` app match these mockups
pixel-for-pixel on the five mocked screens, and to bring every remaining
screen and dialog into the same system so the app reads as one coherent
product.

The mockups are the source of truth and live in the repo at
`docs/superpowers/specs/assets/redesign-2026-12-09/` (01-onboarding,
02-curated-looks, 03-stores, 04-studio, 05-browse). There is no Figma access
(the Figma desktop MCP server is down), so exact values (spacing, type scale)
are read by eye from the PNGs and tuned in-browser against them.

Why now: the current app is functionally complete but visually dated against
the new direction. This is a presentation-layer rebuild — data, API routes,
and domain logic in `@stilindex/core` / `@stilindex/db` stay as they are.

### Branch integration (prerequisite — settled)

The work branch `feat/style-quiz-onramp` and `main` have diverged: `main` is
73 commits ahead and already ships **local try-on** — local 2D dressing
(`local:flux2-klein-4b`, ComfyUI or bundled stable-diffusion.cpp, with Vulkan
hardware detection + install/download) and **local 3D** (`local:modly`, plus
Hunyuan and ComfyUI Trellis engines). It has **no onboarding quiz**. The
onboarding quiz lives only on this branch's 9 commits.

Decision (owner): **merge `main` into `feat/style-quiz-onramp`**, resolve
conflicts, and run the redesign on the integrated branch. This gives both the
onboarding quiz and the existing local rendering. This merge is work unit 0,
done and verified (build + tests green) before any redesign unit starts.

## Goals

- The five mocked screens match the mockups pixel-for-pixel on desktop:
  1. Onboarding — Style Setup (4-step wizard + live style-index panel)
  2. Curated Looks (feed + sticky "Your Look" right rail)
  3. Where to buy — Stores (standalone comparison matrix page)
  4. Try-on Studio (2-step card + large preview pane)
  5. Browse Pieces (category sections + "Your Look" right rail)
- Every other screen and dialog (`/crawl`, `/look` detail, `SwapDialog`,
  `ProfileSheet`, `KeyDrawer`) adopts the same chrome, type, and tokens.
- No regression in behaviour: the builder, swap, complete-look, try-on,
  onboarding-commit, and profile flows keep working exactly as today.

## Non-goals

- No change to domain logic, API contracts, data model, or the crawler.
- No new product features. Every button in the mockups maps to an existing
  action (see "Mockup actions → existing behaviour"); Studio reskins main's
  existing local + cloud rendering without adding capability.
- Not a mobile pixel-match. Mockups are desktop. Mobile stays usable and on-
  brand via documented responsive fallbacks, not a second pixel target.
- No light theme. The app is dark-only, as today.

## Anti-goals (would make this a failure even if it "works")

- Rewriting working domain/data code to chase a visual.
- A right rail that can't collapse on mobile, or that hides the builder on
  small screens — the builder must stay reachable everywhere.
- Losing current accessibility: skip link, focus-visible rings, `aria`
  labelling, keyboard reachability, forced-colors support.
- One giant commit. Work ships as microcommits, each buildable.

## Constraints

- **Git identity:** `jacksonfdam` always for this project. Run
  `gitwho jacksonfdam` before any push or PR.
- **Issues & PRs:** one GitHub issue per work unit (below), assigned to
  `jacksonfdam`; one PR per unit, also assigned to `jacksonfdam`. Issues and
  PR bodies in English. Features start from their issue.
- **Commits:** microcommits, one focused change each, staged as explicit file
  sets (never `git add -A`). English. No assistant attribution of any kind in
  commit messages or PR bodies — they read as the user's own.
- **Stack unchanged:** Next.js App Router, React, Tailwind v4 (`@theme inline`
  in `app/globals.css`), shadcn primitives in `components/ui`, Geist fonts.
- **Personal account only:** `jacksonfdam/stilindex`; never add the work
  account as a collaborator.
- Keep existing tests green; add tests where a work unit changes testable
  logic (e.g. the 4-step wizard grouping).

## Approaches considered

- **A — Foundation-first (chosen).** Build the shared layer first (tokens +
  serif heading font; then the app shell: new top nav, status pill, profile
  sub-bar, and the bottom-tray → right-rail conversion). Then rebuild each of
  the five screens on that shell, reusing existing components and logic. Add
  the `/stores` route. Reskin the leftover screens and dialogs last. Lowest
  risk, every commit buildable, isolates the volatile shell change early.
  Fits Umain "design for change / small changes often / isolate volatile."
- **B — Screen-by-screen vertical slices.** One full screen done end-to-end
  at a time, introducing shared bits as each needs them. Ships a visible
  screen fast, but the shared shell gets reworked repeatedly and the app is
  visually inconsistent mid-flight. More rework. Rejected.
- **C — Static pixel-match spike first, then port.** Throwaway static HTML of
  all five to lock exact spacing/type, sign-off, then port to React. Best
  fidelity certainty but an extra whole pass. Folded into A as a cheaper
  habit: extract tokens up front and tune in-browser, without a separate
  throwaway build.

Chosen: **A**.

## Design system (shared foundation)

Current palette already matches the mockups and stays:

- Surfaces: `--background #0a0a0c`, `--card #141418`, `--secondary/--muted
  #1c1c22`. Text `--foreground #ededf0`, `--muted-foreground #9a9aa5`.
- Primary emerald `--primary #34d399` on `--primary-foreground #04130d`;
  `--warning #f59e0b` (over-budget), `--destructive #f87171`.
- Product tile stays light (`--tile #e9e9ec`) — retailer photos are shot on
  white. Prices stay mono + tabular (`.price`).

New in the system:

- **Serif display font** for screen titles ("Curated Looks", "Where to buy",
  "Try-on Studio", "Browse Pieces", onboarding question headings). Add one
  Geist-compatible serif via `next/font` (builder's call on exact face;
  default proposal: a transitional serif such as `Fraunces` or `Source Serif
  4`), exposed as `--font-heading`. Applied to the new display headings only;
  body and nav stay Geist sans.
- **Status pill** component: "Local · 5/7 stores live" (green dot + mono),
  driven by existing catalog/store-live state behind `CatalogBadge`.
- **Segmented nav** active state: active item boxed (`--secondary` fill,
  foreground text) vs muted inactive, per mockups.
- **Right-rail "Your Look"** surface: sticky card with budget meter, per-slot
  rows (thumbnail, store, name, price, lock toggle), empty slots with "+ Add",
  "Auto-complete empty slots", "Compare stores", "Try on look".

## Shell layout (replaces current layout.tsx arrangement)

Current: `Header` (nav) → row of `[ProfileSidebar | main]` → bottom
`BuilderTraySlot`.

New:

- **Top bar:** `STILINDEX` wordmark · segmented nav (Looks / Browse Pieces /
  Stores) · right side: status pill + "Try-on Studio" button. On onboarding,
  the bar instead shows the "First-time setup" chip + "Runs locally on this
  machine" + "Skip to Looks" (maps to existing onboarding skip).
- **Profile sub-bar** (below top bar, on Looks / Browse / Stores): `Profile:
  <name>` · budget chip · fit chip · palette chip · "Edit style profile"
  (opens existing `ProfileSheet`).
- **Content + right rail:** main column + sticky "Your Look" right rail on
  Looks and Browse. The rail is the current builder, moved from the bottom
  tray into the right column.
- **Mobile fallback (my call):** below `lg`, the right rail detaches into a
  collapsible bottom sheet / drawer (reuse current tray-collapsed behaviour),
  so the builder stays reachable. The profile sub-bar wraps. Nav collapses to
  the same items without the segmented box fill.

## Per-screen specs

### 1. Onboarding — Style Setup (`StyleQuiz`, shown on first run at `/`)

- Re-group the current 7 steps into the mocked 4, keeping `QuizAnswers`:
  - **Budget & Dept** — department + budget min/max.
  - **Fit & Exclusions** — trouser cut + top/outerwear fit (multi-select
    pill chips with ✓), "Things you refuse to wear" as removable red chips +
    "+ Add rule" input, and a "Need a starting point?" preset row (Dark
    Streetwear / Stockholm Tailored / Minimalist Utility) that pre-fills the
    relevant answers. Preset definitions: builder's call, grounded in existing
    `STYLE_GROUPS` / vocab.
  - **Palette & Style** — colour swatches + style-tag buckets.
  - **Try-On Privacy** — consent / local-processing copy (reuse
    `ConsentNotice` content), closing the wizard.
- **Step tabs** across the top (1..4 with ✓ on done, "Active" marker on
  current), matching the mockup.
- **Live "Your style index" panel** on the right: profile name, outfit
  budget, silhouettes, excluded-rules count, and the local-privacy note. It
  reflects the in-progress answers live (derived client-side; no new API).
- Back/Continue buttons per mockup ("Back to Budget", "Continue to Palette &
  Style →"). Final step commits via existing `commitQuiz`.
- Keep the double-submit guard already in place.

### 2. Curated Looks (`/`, feed)

- Serif "Curated Looks" title + sub ("Complete 5-piece outfits matched to
  your budget across 7 Swedish stores. Lock any piece to mix and match.") +
  "Showing N looks".
- Each look card: title + budget chip ("Within budget · N kr under") + total;
  a row of 5 product tiles (TOP / OUTERWEAR / BOTTOM / SHOES / BAG) each with
  name, price, store; footer "Load into Your Look" (primary) + "Compare 7
  stores" + "Try on look". Reuses `LookCard` data, re-laid-out.
- Right rail "Your Look" present (shell).

### 3. Where to buy — Stores (new route `/stores`)

- New standalone page rendering the current `OfferMatrix` as the full-width
  "Where to buy: <look title>" comparison, reached from a look's "Compare
  stores" (`/stores?pieces=…`, same encoding as today's `/look`).
- Header: back link, serif title, over/under-budget chip, total, and "Swap
  all to cheapest (N kr)" (maps to existing swap API / `SwapDialog` logic).
- Matrix: piece rows × store columns, "In this look · In stock" highlight on
  owned cells, "Use this (−N kr)" swap buttons on cheaper alternatives,
  "Go to store ↗" links, "Swap piece". Reuses existing `.offer-matrix` CSS
  and `OfferMatrix` cell logic; restyled to the mockup.
- **Open question (see below):** what the top-nav "Stores" item points to.

### 4. Try-on Studio (`/studio`)

Base: `main`'s Studio already implements the mockup's shape — local 2D
(`local:flux2-klein-4b`, "On this computer · Free · Private") vs cloud fal.ai
models, a "Local mode active" marker, and both cloud 3D (`fal-ai/trellis-2`)
and local 3D (`local:modly`). Unit 7 **reskins** that to the mockup only — no
new rendering capability.

- Serif "Try-on Studio" title + intro. Two numbered step cards:
  1. "Your full-body photo" — choose photo (JPEG/PNG/WebP), EXIF-stripped
     badge, consent checkbox (reuse `ConsentNotice` + current upload).
  2. "Choose rendering model" — "On this computer (Free · Private · ~2 min)"
     (local engine) vs the fal.ai cloud models, with fal.ai key field (reuse
     `KeyDrawer` / `useFalKey`). "Local mode active" marker reflects real
     local status (`/api/tryon/local/status`).
- "Dress: <look> (N pieces)" row + "Dress this look (Free)" primary action
  (existing local/cloud render trigger).
- Right **Preview** pane: 2D Photo / 3D (Trellis 2 · $0.30) toggle, the
  rendered image, "Total outfit cost" + "Buy these pieces →". Reuses current
  `Studio` / `Viewport` wiring and keeps the existing cost estimate + run-guard
  on the paid cloud 3D step.

### 5. Browse Pieces (`/browse`)

- Serif "Browse Pieces" title + "N pieces indexed". Filter row: store select,
  max-price input, "Match my profile" toggle, "Reset filters" (reuse
  `BrowseFilters`). Category tabs: All / Tops / Outerwear / Bottoms / Shoes /
  Bags with counts.
- Category sections of product cards (store · colour, name, price, store;
  "Add to look" / "In your look"; "Go to store ↗"). Reuses `ProductCard`.
- Right rail "Your Look" present (shell).

## Mockup actions → existing behaviour (no new features)

- "Load into Your Look" → builder replace/merge (existing `useBuilder`).
- "Auto-complete empty slots" → `POST /api/looks/complete`.
- "Compare stores" / "Compare 7 stores" → `/stores?pieces=…`.
- "Swap all to cheapest" / "Use this (−N kr)" → existing swap
  (`/api/swap`, `SwapDialog`).
- "Try on look" / "Dress this look" → existing try-on flow.
- "Edit style profile" → `ProfileSheet`. "Skip to Looks" → onboarding skip.
- Lock toggles → existing slot `locked` state.

## Work units (one issue + one PR each, assigned jacksonfdam)

0. **Branch integration** — merge `main` into `feat/style-quiz-onramp`, resolve
   conflicts, build + tests green. Prerequisite for everything below.
1. **Design foundation** — serif `--font-heading` via `next/font`, token/
   `globals.css` tweaks, `.price`/heading utilities. Shared, no screen yet.
2. **App shell** — top bar (segmented nav + status pill + Try-on Studio
   button), profile sub-bar, onboarding-mode top bar variant.
3. **Your Look right rail** — convert bottom `BuilderTray` → sticky right rail
   on Looks/Browse; mobile drawer fallback.
4. **Onboarding wizard** — 4-step regrouping, step tabs, live style-index
   panel, preset row. Tests for the regrouping.
5. **Curated Looks** — re-lay-out `LookCard` + feed to the mockup.
6. **Stores page** — new `/stores` route + restyled `OfferMatrix` + swap-all.
7. **Try-on Studio** — 2-step cards + preview pane rework.
8. **Browse Pieces** — category sections + filter row to the mockup.
9. **Leftover reskin** — `/crawl`, `/look` detail, `SwapDialog`,
   `ProfileSheet`, `KeyDrawer` to the new chrome.

Dependency order: 1 → 2 → 3 before 5/8; 4, 6, 7 independent after 1–2; 9 last.

## Left to the builder

- Exact serif face and its weights/scale, tuned in-browser to the mockups.
- Preset definitions for the onboarding "starting point" row.
- Precise spacing/radius/shadow values read from the PNGs.
- Whether the right rail is one shared component consumed by Looks/Browse (and
  Stores/Studio reuse their own layouts) — builder's structural call, as long
  as behaviour is unchanged.

## Calls made by the author (builder-check resolutions)

- **Preview 2D/3D toggle & cost gating:** the Studio preview "3D (Trellis 2 ·
  $0.30)" toggle keeps the existing cost estimate + single-run guard. Flipping
  to 3D reveals the existing paid-Trellis confirm step; it never auto-spends
  the user's fal.ai balance on a toggle click. "2D Photo" is the default view.
- **Status pill in sample mode:** the pill wraps the existing `CatalogBadge`
  state — "Local · <N>/7 stores live" for live; in `mode === 'sample'` it
  keeps the current SAMPLE warning state, styled as a pill ("Local · sample
  catalog" in warning colour). No new state.
- **Top-bar "Try-on Studio" button:** passes the current builder's pieces to
  `/studio?pieces=…`; an empty builder opens the studio's existing empty /
  refusal page. Same pattern as the Stores default below.
- **Browse category tabs:** in-page scroll anchors over the existing category
  sections (layout only) — no new filter/query state, matching today's "all
  sections at once" model.

## Settled decisions (owner)

- **Base branch:** merge `main` into `feat/style-quiz-onramp` (work unit 0),
  then redesign on top. See "Branch integration".
- **Top-nav "Stores":** keep today's `/crawl` (catalog/stores status) behind
  the "Stores" nav item; reach the per-look matrix as `/stores?pieces=…` from a
  look's "Compare stores".
- **Studio:** reskin `main`'s existing local + cloud Studio to the mockup; do
  not rebuild or extend local rendering. Pure reskin.

No open questions remain.
