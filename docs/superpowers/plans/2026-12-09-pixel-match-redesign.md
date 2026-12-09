# Pixel-match Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `apps/web` match the five Stitch mockups pixel-for-pixel on
desktop and bring every other screen into the same visual system, reusing all
existing data, API, and domain logic.

**Architecture:** Foundation-first (Approach A). Base the work on `main` merged
into `feat/style-quiz-onramp` (main carries local try-on; the branch carries
the onboarding quiz). Build the shared layer (tokens + serif font, then the app
shell and the bottom-tray → right-rail conversion), then reskin each screen on
it, then the leftovers. One GitHub issue + one PR per work unit.

**Tech Stack:** Next.js App Router, React, Tailwind v4 (`@theme inline` in
`app/globals.css`), shadcn primitives, Geist fonts + one new serif via
`next/font`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-pixel-match-redesign-design.md`
(mockups in `docs/superpowers/specs/assets/redesign-2026-12-09/`).

## Global Constraints

- Git identity `jacksonfdam` always; run `gitwho jacksonfdam` before any push or
  PR. Personal repo `jacksonfdam/stilindex` only; never add the work account.
- One GitHub issue per work unit, assigned `jacksonfdam`; one PR per unit, also
  assigned `jacksonfdam`. Issues and PR bodies in English. Open the issue first,
  branch/PR reference it.
- Microcommits: one focused change each, explicit staged file sets (never
  `git add -A`). English. No assistant attribution anywhere in commit messages
  or PR bodies — they read as the user's own.
- Presentation only: no change to `@stilindex/core`, `@stilindex/db`, API route
  contracts, or the crawler. Keep all existing tests green.
- Dark theme only. Preserve accessibility: skip link, `focus-visible` rings,
  `aria` labelling, keyboard reachability, forced-colors support.
- Pixel target is desktop; mobile uses documented responsive fallbacks.
- Palette tokens already match the mockups and do not change (`#0a0a0c`,
  `#34d399`, etc.). New: `--font-heading` serif, applied to display headings
  only.

## Review Focus

- **Builder reachable on mobile:** the right rail must collapse to a reachable
  bottom drawer below `lg`; it must never hide the look on small screens.
  (Unit 3 tests the collapsed-state toggle.)
- **Status pill in sample catalog mode:** the pill must render the existing
  SAMPLE warning state, not only the live "N/7 stores" path. (Unit 2.)
- **Empty builder → Studio / Stores:** the top-bar "Try-on Studio" button and a
  look's "Compare stores" with no/empty pieces must reach the existing refusal
  / empty pages, not crash. (Units 2, 6.)
- **Onboarding answers survive the 4-step regrouping:** the same `QuizAnswers`
  must be produced and committed as before the regroup. (Unit 4 tests.)
- **Paid 3D not triggered by a toggle:** the preview 2D/3D toggle must not start
  the paid cloud-Trellis render; the existing cost-estimate + run-guard confirm
  stays. (Unit 7.)

---

## Work unit 0 — Branch integration

Issue: "Merge main into feat/style-quiz-onramp for redesign base".

**Files:** whole tree (merge). No feature code authored here.

- [ ] **Step 1:** `gitwho jacksonfdam`; confirm clean tree
      (`git json-status`), stash/commit the two untracked spec+plan docs first.
- [ ] **Step 2:** `git fetch origin`; `git merge origin/main` into
      `feat/style-quiz-onramp`.
- [ ] **Step 3:** Resolve conflicts. Expected hot spots: `apps/web/app/page.tsx`
      (onboarding gate vs main's feed), `apps/web/app/layout.tsx`,
      `apps/web/lib/tryon/*`, `apps/web/app/studio/*`, `app/globals.css`,
      `components/tryon/Studio.tsx`. Keep both the onboarding quiz (branch) and
      local try-on (main).
- [ ] **Step 4:** `pnpm install` then `pnpm -w test` and `pnpm -w build`.
      Expected: all green.
- [ ] **Step 5:** Manually verify in dev (`run.sh` / preview): first-run
      onboarding shows, and `/studio?pieces=…` shows local + cloud options.
- [ ] **Step 6:** Commit the merge; open PR assigned `jacksonfdam`.

**Gate:** build + full test suite green on the merged branch before unit 1.

---

## Work unit 1 — Design foundation

Issue: "Add serif heading font and redesign tokens".

**Files:**
- Modify: `apps/web/app/layout.tsx` (register serif via `next/font`, add its
  CSS variable to `<html>`).
- Modify: `apps/web/app/globals.css` (`--font-heading` → serif in `@theme
  inline`; a `.display` utility for serif headings; any spacing/radius tokens
  the mockups need).

**Interfaces:**
- Produces: `--font-heading` CSS var (serif) and a `.display` class consumed by
  every screen's title in later units.

- [ ] **Step 1:** Pick a Geist-compatible serif (default: `Fraunces` via
      `next/font/google`), add it in `layout.tsx` with a `--font-serif`
      variable on `<html>`.
- [ ] **Step 2:** In `globals.css`, set `--font-heading: var(--font-serif)` and
      add `.display { font-family: var(--font-heading); }` plus the mockup's
      heading scale.
- [ ] **Step 3:** Verify in preview: a throwaway `<h1 class="display">` renders
      in the serif; `pnpm -w build` green.
- [ ] **Step 4:** Commit (`layout.tsx`, `globals.css`).

No unit test — font wiring is verified in-browser.

---

## Work unit 2 — App shell (top bar, status pill, profile sub-bar)

Issue: "Rebuild app shell to redesign chrome".

**Files:**
- Modify: `apps/web/components/shell/Header.tsx` (segmented nav active state;
  right side: status pill + "Try-on Studio" button).
- Modify: `apps/web/components/shell/CatalogBadge.tsx` → render as the status
  pill ("Local · N/7 stores live" | SAMPLE warning pill).
- Create: `apps/web/components/shell/ProfileBar.tsx` (profile sub-bar:
  `Profile: <name>` · budget · fit · palette chips · "Edit style profile").
- Create: `apps/web/components/shell/TryOnStudioButton.tsx` (reads current
  builder pieces; links `/studio?pieces=…`, or `/studio` when empty).
- Modify: `apps/web/app/layout.tsx` (place `ProfileBar` under `Header`;
  onboarding-mode top-bar variant: "First-time setup" + "Runs locally" +
  "Skip to Looks").

**Interfaces:**
- Consumes: builder state hook (`useBuilder`) for the Try-on button pieces.
- Produces: `<ProfileBar />`, `<TryOnStudioButton />` consumed by layout.

- [ ] **Step 1 (test):** `CatalogBadge.test.tsx` — given `mode: 'sample'`, the
      pill renders the SAMPLE text in the warning class; given live, renders
      "Local · 5/7 stores live". Assert both branches.
- [ ] **Step 2:** Run the test — expect FAIL (new sample branch).
- [ ] **Step 3:** Implement the pill states in `CatalogBadge.tsx`.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Build `Header.tsx` segmented nav + place pill and
      `TryOnStudioButton`. Verify active-item box in preview against
      `02-curated-looks.webp`.
- [ ] **Step 6:** Build `ProfileBar.tsx` from the active profile; wire "Edit
      style profile" to the existing `ProfileSheet`.
- [ ] **Step 7:** Add the onboarding top-bar variant in `layout.tsx`
      ("Skip to Looks" → existing onboarding skip route).
- [ ] **Step 8:** `pnpm -w test` + visual check against mockups 2 and 1; commit
      per file group (pill; nav; profile bar; layout).

---

## Work unit 3 — "Your Look" right rail

Issue: "Move builder tray to sticky right rail with mobile drawer".

**Files:**
- Create: `apps/web/components/builder/YourLookRail.tsx` (sticky right-rail
  presentation of the builder: budget meter, per-slot rows with thumbnail /
  store / name / price / lock toggle, empty "+ Add" slots, "Auto-complete empty
  slots", "Compare stores", "Try on look").
- Modify: `apps/web/components/builder/BuilderSlots.tsx` /
  `apps/web/app/layout.tsx` (render the rail in the right column on `/` and
  `/browse`; keep the collapsed bottom-drawer behaviour below `lg`).
- Modify: `apps/web/components/builder/useBuilder.ts` only if the collapsed
  hook needs a breakpoint tweak (reuse `useTrayCollapsed`).

**Interfaces:**
- Consumes: `useBuilder`, `builderPieces`, `builderTotal`, `slotsFromLook`,
  `BudgetMeter`, `/api/looks/complete` (all existing).
- Produces: `<YourLookRail budget={…} />`.

- [ ] **Step 1 (test):** `YourLookRail.test.tsx` — collapsed state: below the
      drawer breakpoint the rail renders a toggle and hides slot rows when
      collapsed, shows them when expanded (drive `useTrayCollapsed`). Assert the
      toggle flips visibility.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Implement `YourLookRail.tsx` reusing the current tray's
      complete/auto-complete logic; desktop = sticky right column, mobile =
      bottom drawer.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Swap the bottom `BuilderTraySlot` for the rail in layout on
      `/` and `/browse`; verify budget-over state (warning) against mockup 2's
      "268 kr over" rail.
- [ ] **Step 6:** `pnpm -w test`; visual check; commit (rail; layout wiring).

---

## Work unit 4 — Onboarding 4-step wizard

Issue: "Regroup onboarding into 4-step wizard with live style-index panel".

**Files:**
- Modify: `apps/web/components/onboarding/StyleQuiz.tsx` (7 steps → 4: Budget &
  Dept / Fit & Exclusions / Palette & Style / Try-On Privacy; step tabs; preset
  row; live side panel).
- Create: `apps/web/components/onboarding/StyleIndexPanel.tsx` (live "Your style
  index": name, budget, silhouettes, excluded count, privacy note from
  in-progress answers).
- Create: `apps/web/components/onboarding/presets.ts` (Dark Streetwear /
  Stockholm Tailored / Minimalist Utility → partial `QuizAnswers`, grounded in
  `quizOptions` / core vocab).
- Modify: `apps/web/components/onboarding/quizOptions.ts` if preset tags need a
  named export.

**Interfaces:**
- Consumes: `QuizAnswers`, `commitQuiz`, `COLOR_VOCAB`, `STYLE_GROUPS`,
  `TOP_FIT_OPTIONS`, `TROUSER_FIT_OPTIONS`, `DEALBREAKER_PRESETS` (existing).
- Produces: `STYLE_PRESETS: { id, label, answers: Partial<QuizAnswers> }[]`;
  `<StyleIndexPanel answers={…} />`.

- [ ] **Step 1 (test):** `StyleQuiz.test.tsx` (or extend
      `quizOptions.test.ts`) — walking the 4 steps with the same selections as
      the old 7-step flow produces an identical `QuizAnswers` object passed to
      `commitQuiz`. Assert the committed answers deep-equal the expected.
- [ ] **Step 2 (test):** `presets.test.ts` — applying `STYLE_PRESETS` "Dark
      Streetwear" sets the expected palette/fit/style tags on `QuizAnswers`.
- [ ] **Step 3:** Run both — expect FAIL.
- [ ] **Step 4:** Implement `presets.ts`, `StyleIndexPanel.tsx`, and the 4-step
      regroup in `StyleQuiz.tsx` (keep the double-submit guard).
- [ ] **Step 5:** Run — expect PASS.
- [ ] **Step 6:** Visual check against `01-onboarding.png` (step tabs, preset
      row, red exclusion chips, side panel). Commit (presets; panel; quiz).

---

## Work unit 5 — Curated Looks feed

Issue: "Reskin Looks feed and look cards to mockup".

**Files:**
- Modify: `apps/web/components/look/LookCard.tsx` (title + budget chip + total;
  5 labelled product tiles; footer "Load into Your Look" / "Compare 7 stores" /
  "Try on look").
- Modify: `apps/web/app/page.tsx` (serif "Curated Looks" title + sub + "Showing
  N looks"; feed layout beside the right rail).
- Modify: `apps/web/components/look/PieceTile.tsx` / `BudgetChip.tsx` as needed
  for the tile labels and chip copy.

**Interfaces:**
- Consumes: `OutfitLook`, `suggestLooks`, `lookHref`, builder "load" action.

- [ ] **Step 1:** Reskin `LookCard` to the mockup; "Load into Your Look" calls
      the existing builder replace/merge; "Compare 7 stores" → `/stores?pieces=…`.
- [ ] **Step 2:** Update `page.tsx` header + feed grid.
- [ ] **Step 3:** Visual check against `02-curated-looks.webp`; `pnpm -w test`
      green (no logic change). Commit (LookCard; page; tiles).

No new unit test — data unchanged; verified visually + existing tests.

---

## Work unit 6 — Stores page (`/stores`)

Issue: "Add standalone /stores where-to-buy page".

**Files:**
- Create: `apps/web/app/stores/page.tsx` (reads `?pieces=…` like `/look`;
  resolves the look; renders header + `OfferMatrix`).
- Modify: `apps/web/components/look/OfferMatrix.tsx` (restyle to the mockup;
  "In this look · In stock" highlight, "Use this (−N kr)", "Go to store ↗",
  "Swap piece").
- Create/Modify: a "Swap all to cheapest (N kr)" action using the existing swap
  logic (`/api/swap` / `SwapDialog`).
- Modify: `apps/web/components/shell/Header.tsx` — "Stores" nav stays → `/crawl`
  (settled); "Compare stores" everywhere → `/stores?pieces=…`.

**Interfaces:**
- Consumes: `resolveLook`, `decodePieces`, `loadContext`, swap API, the
  existing `.offer-matrix` CSS.

- [ ] **Step 1 (test):** `app/stores` route test (mirror
      `app/api/looks/detail/detail.test.ts` style or a component render test) —
      given a valid `pieces` param, the page renders the matrix title "Where to
      buy: <look>"; given empty/invalid pieces, renders the empty/refusal state
      (no crash).
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3:** Implement `app/stores/page.tsx` reusing `/look`'s resolve
      path; restyle `OfferMatrix`; wire "Swap all to cheapest".
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** Point all "Compare stores" links to `/stores?pieces=…`; keep
      "Stores" nav → `/crawl`.
- [ ] **Step 6:** Visual check against `03-stores.png`. Commit (route; matrix;
      swap-all; links).

---

## Work unit 7 — Try-on Studio reskin

Issue: "Reskin Try-on Studio to mockup (local + cloud, preview pane)".

**Files:**
- Modify: `apps/web/components/tryon/Studio.tsx` (main's version: two numbered
  step cards; model choice = local `flux2-klein-4b` vs cloud fal.ai models;
  "Local mode active" from `/api/tryon/local/status`; right Preview pane with
  2D/3D toggle, image, cost + "Buy these pieces →").
- Modify: `apps/web/app/studio/page.tsx` (serif title + intro; keep refusal
  page for empty pieces).
- Modify: `apps/web/components/tryon/StepStatus.tsx` / `KeyDrawer.tsx` as
  needed for the card chrome and the fal.ai key field.

**Interfaces:**
- Consumes (unchanged): `browserTryOnProvider`, `browserLocalProvider`,
  `LOCAL_LOOK_ENDPOINT`, `LOOK_ENDPOINTS`, `MODEL_ENDPOINT`/`LOCAL_MODEL_ENDPOINT`,
  `estimateCostUSD`, the run-guard.

- [ ] **Step 1 (test):** extend `Studio` test — toggling the preview to "3D"
      does **not** call the model render; it reveals the existing paid-confirm
      step. Assert the render trigger is not invoked on toggle.
- [ ] **Step 2:** Run — expect FAIL (or adjust current test).
- [ ] **Step 3:** Reskin `Studio.tsx` to the two-card + preview layout, keeping
      all provider/cost/run-guard wiring; "Dress this look" uses the existing
      local/cloud trigger.
- [ ] **Step 4:** Run — expect PASS; full `pnpm -w test` green.
- [ ] **Step 5:** Visual check against `04-studio.png`. Commit (studio; page;
      step chrome).

---

## Work unit 8 — Browse Pieces reskin

Issue: "Reskin Browse Pieces to mockup".

**Files:**
- Modify: `apps/web/app/browse/page.tsx` (serif "Browse Pieces" + "N pieces
  indexed"; filter row; category tabs as in-page anchors with counts; category
  sections; right rail present).
- Modify: `apps/web/components/product/BrowseFilters.tsx` (store select, max
  price, "Match my profile", "Reset filters" to the mockup).
- Modify: `apps/web/components/product/ProductCard.tsx` (store · colour, name,
  price, store; "Add to look" / "In your look"; "Go to store ↗").

**Interfaces:**
- Consumes: existing browse query/filter state; `ProductCard` add-to-look.

- [ ] **Step 1:** Reskin filter row + category tabs (anchor links to each
      `ProductRow` section; counts from existing data). No new query state.
- [ ] **Step 2:** Reskin `ProductCard` states.
- [ ] **Step 3:** Visual check against `05-browse.png`; `pnpm -w test` green.
      Commit (page; filters; card).

No new unit test — filtering logic unchanged (anchors only).

---

## Work unit 9 — Leftover reskin

Issue: "Reskin remaining screens and dialogs to new system".

**Files:**
- Modify: `apps/web/app/crawl/page.tsx` + `components/crawl/CrawlPanel.tsx`.
- Modify: `apps/web/app/look/page.tsx` + `components/look/LookHeader.tsx`
  (apply serif title + new chrome; it still links to `/stores`).
- Modify: `components/look/SwapDialog.tsx`, `components/profile/ProfileSheet.tsx`,
  `components/tryon/KeyDrawer.tsx` (dialog chrome to match).

- [ ] **Step 1:** Apply the serif titles, tokens, and control styles to each;
      no behaviour change.
- [ ] **Step 2:** `pnpm -w test` + `pnpm -w build` green; spot-check each screen
      in preview. Commit per screen/dialog group.

---

## Self-review notes

- **Spec coverage:** units 0–9 map 1:1 to the spec's work units 0–9; every
  mocked screen (onboarding 4, looks 5, stores 6, studio 7, browse 8) and the
  shared shell (1–3) and leftovers (9) are covered.
- **Review Focus:** mobile drawer (unit 3 test), sample pill (unit 2 test),
  empty builder → studio/stores (units 2, 6 tests), onboarding answer parity
  (unit 4 test), paid-3D-not-on-toggle (unit 7 test) — each pinned to its unit.
- **Proportion:** visual units carry "reskin + verify against mockup" rather
  than per-pixel code, because pixel values are read in-browser from the PNGs,
  not decided here; logic units carry real tests.
