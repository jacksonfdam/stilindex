# Style Quiz On-Ramp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A first-run style quiz on the home page that fills and activates the user's profile in a handful of taps, reused from the profile switcher to make more profiles.

**Architecture:** Pure answer→profile mapping and gate logic live in `packages/core` (`onboarding/`), reusing the existing canonical tag vocabularies. The Next.js home route gates on "genuine first run" (seeded default, only profile, no skip cookie) and renders a client quiz stepper that commits through the existing `/api/profiles` routes. Women sample products are added so a fresh install produces a real feed for any department.

**Tech Stack:** TypeScript, Next.js (modified build — see Global Constraints), React client components, Tailwind, Zod, better-sqlite3, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-style-quiz-onramp-design.md`

## Global Constraints

- Next.js in this repo is a modified build; read the relevant guide under `node_modules/next/dist/docs/` before writing app code (`apps/web/AGENTS.md`). Do not commit the auto-generated `AGENTS.md` churn separately.
- Quiz options emit only tags from the canonical vocabularies exported by core: `COLOR_VOCAB`, `FIT_VOCAB`, `STYLE_VOCAB` (`packages/core/src/vocab.ts`). Never invent tag strings.
- No schema change, no new DB table. Skip state is a cookie, not a row.
- No AI, no photo, no network call in the onboarding path. Nothing leaves the machine.
- All code, comments, tests and commit messages in English.
- Commits: microcommits, one focused change each; stage an explicit file set per commit (never `git add -A`); no assistant attribution of any kind in the message (no `Co-Authored-By`, no "Generated with" — per the user's global rules, which override the session attribution reminder).
- Test runner: `pnpm vitest run <path>` for one file, `pnpm vitest run <path> -t "<name>"` for one test. `pnpm test` runs all. `pnpm typecheck` and `pnpm lint` must stay green.
- Every generated sample product must be fictional (invented brand, illustrative price, placeholder image, store-home link) — follow the header rules in `scripts/build-sample-catalog.ts`.

## Review Focus

- **Empty multi-select** — user taps nothing on the style or palette step. `quizAnswersToProfileInput` must still return a schema-valid profile (empty tag lists are allowed). Pinned in Task 1.
- **Inverted budget** — the range control yields `budgetMinSEK > budgetMaxSEK`. Mapping must order them before building the profile, or `StyleProfileInputSchema` rejects it. Pinned in Task 1.
- **Coincidental default match with multiple profiles** — a returning user's active profile deep-equals the seeded default but other profiles exist. The gate must NOT show the quiz. Pinned in Task 1 (`shouldShowOnboarding`).
- **Commit partial failure** — `activate` or `delete-default` fails after `create`. The user must see an error and keep the created profile (no rollback, no orphan cleanup promise). Pinned in Task 5.
- **Woman on a fresh install** — after Task 2, a representative women profile must yield at least one suggested look from the bundled catalog. Pinned in Task 2.

---

### Task 1: Core onboarding helpers (gate + mapping)

**Files:**
- Create: `packages/core/src/onboarding/profile-match.ts`
- Create: `packages/core/src/onboarding/quiz.ts`
- Create: `packages/core/src/onboarding/profile-match.test.ts`
- Create: `packages/core/src/onboarding/quiz.test.ts`
- Modify: `packages/core/src/index.ts` (add `export * from './onboarding/profile-match';` and `export * from './onboarding/quiz';`)

**Interfaces:**
- Consumes: `DEFAULT_PROFILE`, `StyleProfile`, `StyleProfileInput`, `StyleProfileInputSchema`, `Department`, `COLOR_VOCAB`, `FIT_VOCAB`, `STYLE_VOCAB` from core.
- Produces:
  - `isSeededDefault(profile: StyleProfile | StyleProfileInput): boolean`
  - `shouldShowOnboarding(args: { active: StyleProfile; profileCount: number; skipped: boolean }): boolean`
  - `interface QuizAnswers { department: Department; styleTags: string[]; palette: string[]; topFits: string[]; trouserCuts: string[]; exclusions: string[]; budgetMinSEK: number; budgetMaxSEK: number; name?: string }`
  - `quizAnswersToProfileInput(answers: QuizAnswers): StyleProfileInput`
  - `suggestProfileName(styleTags: string[]): string`

- [ ] **Step 1: Write failing tests for `isSeededDefault` / `shouldShowOnboarding`**

```ts
// profile-match.test.ts
it('is true for the untouched seeded default', () => {
  expect(isSeededDefault({ ...DEFAULT_PROFILE, id: 'x' } as StyleProfile)).toBe(true);
});
it('is false once any field is edited', () => {
  expect(isSeededDefault({ ...DEFAULT_PROFILE, id: 'x', palette: ['blue'] } as StyleProfile)).toBe(false);
});
it('shows onboarding only for the lone untouched default, not skipped', () => {
  const active = { ...DEFAULT_PROFILE, id: 'x' } as StyleProfile;
  expect(shouldShowOnboarding({ active, profileCount: 1, skipped: false })).toBe(true);
  expect(shouldShowOnboarding({ active, profileCount: 2, skipped: false })).toBe(false); // Review Focus
  expect(shouldShowOnboarding({ active, profileCount: 1, skipped: true })).toBe(false);
});
```

- [ ] **Step 2: Run them, verify they fail** — `pnpm vitest run packages/core/src/onboarding/profile-match.test.ts` → FAIL (not defined).

- [ ] **Step 3: Implement `profile-match.ts`.** `isSeededDefault` compares every key of `DEFAULT_PROFILE` against `profile` (ignore `id`): scalars with `===`, tag arrays as same-length same-order element equality. `shouldShowOnboarding` returns `isSeededDefault(active) && profileCount === 1 && !skipped`.

- [ ] **Step 4: Run, verify pass.**

- [ ] **Step 5: Write failing tests for the mapping**

```ts
// quiz.test.ts
it('maps answers to a schema-valid profile', () => {
  const p = quizAnswersToProfileInput({ department: 'men', styleTags: ['techwear'], palette: ['black'], topFits: ['boxy'], trouserCuts: ['wide-leg'], exclusions: ['skinny jeans'], budgetMinSEK: 1000, budgetMaxSEK: 3000 });
  expect(StyleProfileInputSchema.safeParse(p).success).toBe(true);
  expect(p.proportions).toBe('');
  expect(p.age).toBeNull();
});
it('tolerates empty selections', () => { // Review Focus
  const p = quizAnswersToProfileInput({ department: 'women', styleTags: [], palette: [], topFits: [], trouserCuts: [], exclusions: [], budgetMinSEK: 0, budgetMaxSEK: 5000 });
  expect(StyleProfileInputSchema.safeParse(p).success).toBe(true);
});
it('orders an inverted budget', () => { // Review Focus
  const p = quizAnswersToProfileInput({ department: 'men', styleTags: [], palette: [], topFits: [], trouserCuts: [], exclusions: [], budgetMinSEK: 4000, budgetMaxSEK: 1000 });
  expect(p.budgetMinSEK).toBe(1000);
  expect(p.budgetMaxSEK).toBe(4000);
});
it('suggests a name from the top style tags', () => {
  expect(suggestProfileName(['techwear', 'minimalist'])).toBe('Techwear minimalist');
  expect(suggestProfileName([])).toBe('My style');
});
```

- [ ] **Step 6: Run, verify fail.**

- [ ] **Step 7: Implement `quiz.ts`.** `quizAnswersToProfileInput` sorts the two budget values min/max, sets `age`/`heightCm`/`weightKg` to `null` and `proportions` to `''`, uses `answers.name?.trim() || suggestProfileName(answers.styleTags)` (clamped to 60 chars), passes the rest through. `suggestProfileName` capitalises and joins the first two style tags; `'My style'` when none.

- [ ] **Step 8: Run both test files, verify pass.** — `pnpm vitest run packages/core/src/onboarding`.

- [ ] **Step 9: Commit** — stage the four onboarding files + `index.ts`. `feat(core): add onboarding gate and quiz-to-profile mapping`.

---

### Task 2: Women sample products

**Files:**
- Modify: `scripts/build-sample-catalog.ts` (add women garments covering the women-relevant color/style/fit vocabulary + a few off-palette/excluded pieces, `department: 'women'`)
- Regenerate: `packages/db/src/sample-catalog.json` (via `pnpm samples`)
- Create: `packages/db/src/sample-catalog.women.test.ts`

**Interfaces:**
- Consumes: `SAMPLE_CATALOG`, `suggestLooks`, `filterCandidates` from core/db; the `g(...)` garment helper in the script.

- [ ] **Step 1: Write the failing test**

```ts
import { SAMPLE_CATALOG } from './seed';
import { suggestLooks, filterCandidates, type StyleProfile } from '@stilindex/core';
it('ships enough women samples for a real first feed', () => {
  const women = SAMPLE_CATALOG.filter((p) => p.department === 'women');
  expect(women.length).toBeGreaterThanOrEqual(20);
});
it('a representative women profile gets at least one look', () => { // Review Focus
  const profile = { id: 'w', name: 'W', department: 'women', age: null, heightCm: null, weightKg: null, proportions: '', trouserCuts: ['straight'], topFits: ['regular'], styleTags: ['minimalist'], palette: ['black', 'white'], exclusions: [], budgetMinSEK: 0, budgetMaxSEK: 10000 } as StyleProfile;
  const candidates = filterCandidates(SAMPLE_CATALOG, profile);
  expect(suggestLooks({ candidates, profile, limit: 4 }).length).toBeGreaterThan(0);
});
```
(Confirm the exact `filterCandidates` export name against `packages/core/src/engine/filter.ts` before writing; adjust the import if it differs.)

- [ ] **Step 2: Run, verify fail** — `pnpm vitest run packages/db/src/sample-catalog.women.test.ts` → FAIL (too few women items / no look).

- [ ] **Step 3: Add women garments to `build-sample-catalog.ts`.** Follow the existing `Garment`/`g(...)` pattern and the file's fiction rules. Cover tops, bottoms, footwear (and some outerwear/accessory) with `department: 'women'`, women-plausible styles (`minimalist`, `grunge`, `utility`, …), palette across `COLOR_VOCAB`, fits across `FIT_VOCAB`, sold in several stores, with a few reduced and a few off-palette/excluded pieces so filters do work. Keep output deterministic (no randomness, fixed `FETCHED_AT`).

- [ ] **Step 4: Regenerate** — `pnpm samples`. Verify `sample-catalog.json` changed and still parses.

- [ ] **Step 5: Run, verify pass.** Also run `pnpm vitest run packages/db` to confirm no existing sample test broke.

- [ ] **Step 6: Commit** — stage `scripts/build-sample-catalog.ts`, `packages/db/src/sample-catalog.json`, the new test. `feat(samples): add women sample products`.

---

### Task 3: Skip cookie + route

**Files:**
- Create: `apps/web/app/api/onboarding/skip/route.ts`
- Create: `apps/web/lib/server/onboarding.ts`
- Create: `apps/web/lib/server/onboarding.test.ts`

**Interfaces:**
- Produces:
  - `const ONBOARDING_SKIP_COOKIE = 'stilindex_onboarding_skipped'`
  - `hasSkippedOnboarding(): Promise<boolean>` (reads `cookies()` from `next/headers`)
  - `POST /api/onboarding/skip` → sets that cookie (`path '/'`, `httpOnly`, 1-year `maxAge`), returns `204`.

- [ ] **Step 1: Write the failing test** for `hasSkippedOnboarding`, mocking `next/headers` `cookies()` to return a store with and without the cookie. Assert `true`/`false` accordingly. (Match the mocking style used in existing `apps/web` route/server tests; check `app/api/profiles/profiles.test.ts` for the pattern.)

- [ ] **Step 2: Run, verify fail** — `pnpm vitest run apps/web/lib/server/onboarding.test.ts`.

- [ ] **Step 3: Implement `onboarding.ts`** (constant + reader) **and `route.ts`** (POST sets the cookie via the route handler response, returns 204).

- [ ] **Step 4: Run, verify pass.**

- [ ] **Step 5: Commit** — stage the three files. `feat(web): add onboarding skip cookie and route`.

---

### Task 4: Home gate

**Files:**
- Modify: `apps/web/app/page.tsx`

**Interfaces:**
- Consumes: `shouldShowOnboarding` (Task 1), `hasSkippedOnboarding` (Task 3), `listProfiles` (db), `loadContext`, `StyleQuiz` (Task 5).
- Produces: nothing new.

- [ ] **Step 1: Wire the gate.** In the `Feed` server component, after `loadContext`, read `profileCount = listProfiles(db).length` and `skipped = await hasSkippedOnboarding()`. If `shouldShowOnboarding({ active: profile, profileCount, skipped })`, render `<StyleQuiz mode="onboarding" seededDefaultId={profile.id} />` instead of the looks list. Otherwise the existing feed is unchanged. Keep it inside the existing `<Suspense>`.

- [ ] **Step 2: Typecheck + lint** — `pnpm typecheck && pnpm lint`. Expected: clean. (Gate logic itself is already unit-tested in Task 1; no new test here — this step is wiring. The `Review` of this task is the whole-branch review.)

- [ ] **Step 3: Commit** — stage `app/page.tsx`. `feat(web): show the style quiz on a genuine first run`. (Depends on Task 5's `StyleQuiz`; sequence Task 5 before this commit builds, or land them together — see self-review note.)

---

### Task 5: StyleQuiz component + commit helper

**Files:**
- Create: `apps/web/components/onboarding/quizOptions.ts` (presentation groups built from `STYLE_VOCAB`/`COLOR_VOCAB`/`FIT_VOCAB` + dealbreaker presets)
- Create: `apps/web/lib/onboarding.ts` (client commit helper)
- Create: `apps/web/lib/onboarding.test.ts`
- Create: `apps/web/components/onboarding/StyleCard.tsx` (result summary)
- Create: `apps/web/components/onboarding/StyleQuiz.tsx` (stepper container)

**Interfaces:**
- Consumes: `callApi` (`lib/api`), `quizAnswersToProfileInput`, `QuizAnswers`, vocab arrays (core), `useRouter`.
- Produces:
  - `commitQuiz(answers: QuizAnswers, opts: { seededDefaultId?: string }): Promise<ApiResult<StyleProfile>>` in `lib/onboarding.ts` — create → activate → (if `seededDefaultId`) delete default.
  - `StyleQuiz({ mode: 'onboarding' | 'new', seededDefaultId?: string, onDone?: () => void })`.
  - `STYLE_GROUPS`, `COLOR_OPTIONS`, `FIT_OPTIONS`, `DEALBREAKER_PRESETS` in `quizOptions.ts`.

- [ ] **Step 1: Write failing tests for `commitQuiz`** (mock `callApi`):

```ts
it('creates, activates, and deletes the seeded default on onboarding', async () => {
  // callApi mock: POST /api/profiles -> {ok,data:{id:'new'}}; activate -> ok; delete -> ok
  const r = await commitQuiz(answers, { seededDefaultId: 'seed' });
  expect(r.ok).toBe(true);
  // assert calls in order: POST /api/profiles, POST /api/profiles/new/activate, DELETE /api/profiles/seed
});
it('surfaces an error and skips delete when activate fails', async () => { // Review Focus
  // activate -> {ok:false}; expect result not ok, DELETE never called
});
it('does not delete anything in "new" mode', async () => {
  const r = await commitQuiz(answers, {});
  // expect only POST + activate, no DELETE
});
```

- [ ] **Step 2: Run, verify fail** — `pnpm vitest run apps/web/lib/onboarding.test.ts`.

- [ ] **Step 3: Implement `lib/onboarding.ts`.** `commitQuiz` calls `quizAnswersToProfileInput(answers)`, `POST /api/profiles`; on success `POST /api/profiles/{id}/activate`; if that fails return the failure (no delete); on success, when `seededDefaultId` is set, `DELETE /api/profiles/{seededDefaultId}` (ignore its failure — worst case a stray profile). Return the created profile result.

- [ ] **Step 4: Run, verify pass.**

- [ ] **Step 5: Implement `quizOptions.ts`.** Group `STYLE_VOCAB` into a few labelled buckets; expose `COLOR_OPTIONS` (tag + hex, reuse the swatch hex from `build-sample-catalog.ts`'s `COLOUR_HEX` or inline), `FIT_OPTIONS` split into top fits vs trouser cuts, and ~4–6 `DEALBREAKER_PRESETS` mapping a label to an exclusion phrase (e.g. "No skinny jeans" → `skinny jeans`). Every vocab tag must appear in exactly one option list.

- [ ] **Step 6: Implement `StyleCard.tsx`.** Pure presentational: given chosen answers, render a style-direction line (from top style tags), palette swatches, and recommended top/trouser fits — the kept parts of the mockup. No score/age/hair/grooming.

- [ ] **Step 7: Implement `StyleQuiz.tsx`.** Client stepper holding `QuizAnswers` state across steps: department → style chips → palette → fits → dealbreakers → budget → `StyleCard` review. Back/Next per step; a "Skip for now" control that `POST`s `/api/onboarding/skip` then `router.refresh()`. On "Use this profile" call `commitQuiz`, then `router.refresh()` (onboarding) or `onDone?.()` (new mode); show the failure message on error. Follow the app's dark Tailwind/shadcn component style; reuse `ProfileForm` field controls where natural. Read the Next.js docs note (Global Constraints) before writing.

- [ ] **Step 8: Typecheck + lint**, then run the whole suite — `pnpm typecheck && pnpm lint && pnpm test`. Expected: clean.

- [ ] **Step 9: Commit** — stage the five files (plus `app/page.tsx` from Task 4 if landing them together). `feat(web): add the style quiz on-ramp and result card`.

---

### Task 6: Switcher reuse — new profile from quiz

**Files:**
- Modify: `apps/web/components/profile/ProfilePanel.tsx` (or `ProfileSwitcher.tsx`) to add a "New profile from quiz" entry that opens `<StyleQuiz mode="new" onDone={...}>` in a dialog/sheet.

**Interfaces:**
- Consumes: `StyleQuiz` (Task 5), existing `router.refresh()` pattern.

- [ ] **Step 1: Add the control.** A button near the existing switcher actions opens the quiz (dialog/sheet consistent with `ProfileSheet`). `onDone` closes it and `router.refresh()`. In `new` mode `commitQuiz` creates + activates without deleting anything.

- [ ] **Step 2: Typecheck + lint + full suite** — `pnpm typecheck && pnpm lint && pnpm test`. Expected: clean.

- [ ] **Step 3: Commit** — stage the modified component(s). `feat(web): open the style quiz from the profile switcher`.

---

## Self-review notes

- **Task 4 ↔ Task 5 ordering.** Task 4's `app/page.tsx` imports `StyleQuiz` from Task 5, so Task 4 does not build alone. Execute Task 5 before Task 4's commit, or land both in one commit. The subagent/native executor should sequence Task 5 ahead of Task 4.
- **`filterCandidates` name** (Task 2 test) and the **route-test mocking pattern** (Task 3) are the two spots to confirm against the live source before writing the test; both are noted in-task.
- Spec coverage: gate (T1/T4), quiz→profile mapping (T1), quiz UI + result card (T5), skip (T3), switcher reuse (T6), women samples (T2), commit order + partial failure (T5). All five Review Focus items are pinned to owning tasks.
