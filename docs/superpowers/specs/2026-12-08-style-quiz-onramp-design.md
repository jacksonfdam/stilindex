# Style Quiz On-Ramp — Design

Date: 2026-12-08
Status: Draft, awaiting approval

## Intent and the why

A first-time user lands on STILINDEX with the seeded example profile
("Dark streetwear") active. The home feed is built for *that* profile, so
the very first looks a new person sees are not theirs. They have to find
the profile form, understand fields like `topFits` and `palette`, and fill
them in by hand before the app feels like it is for them.

This feature is a **fast on-ramp**: a short, tappable style quiz, shown as
a "style card", that fills the user's profile for them so the first scroll
of looks already fits. The goal is to shorten "open the app" to "looks that
are mine" from minutes of form-filling to a handful of taps. It is an
onboarding path, not a face scan or a shareable score.

## Goals

- First run: home presents the quiz instead of a feed built for someone
  else's taste.
- A person answers a few tap-based questions and ends with a real,
  activated profile whose `palette`, `topFits`, `trouserCuts`, `styleTags`,
  `exclusions`, `department` and budget come from their answers.
- The same quiz is reachable later from the profile switcher, to create
  additional profiles ("create or select").
- No key, no network call, nothing leaves the machine — consistent with the
  project's local-first, privacy-first stance.

## Non-goals

- No photo analysis, no AI vision, no fal.ai call. (Decided with the user:
  input source is "quiz, no photo".)
- No overall "style score", age estimate, face/hair/grooming advice. Those
  parts of the reference mockup have no data behind them in a no-photo quiz
  and do not map to any profile field. The result card keeps only the parts
  that correspond to profile fields (see Result card).
- No change to how looks are scored or assembled. The quiz only produces a
  `StyleProfileInput`; the existing engine does the rest.
- No new persistence layer or schema change. (A skip cookie is used for the
  "skip onboarding" flag — see Resolved from review — which is not a DB
  layer.)

## Anti-goals (what would make this a failure even if it "works")

- A quiz so long it is just the profile form with extra steps. If it is not
  faster and friendlier than the current form, it has failed.
- Quiz options that emit tags no product carries, so the resulting profile
  matches nothing and the first feed is empty. The quiz must speak the
  tag vocabulary the catalog uses.
- Trapping the user: an onboarding path with no visible way to skip to the
  app or to the manual form.

## Constraints

- **Tag vocabulary.** Profile matching is overlap-based: `palette` against a
  product's `colorTags`, `styleTags` against `styleTags`, fits against
  `fitTags` (`packages/core/src/engine/score.ts`, `filter.ts`). Tags are
  free strings (`tagList`, `schema.ts:27`). The quiz's options must emit
  tags that products actually carry. The bundled sample catalog
  (`packages/db/src/sample-catalog.json`, 128 items, men/all) uses:
  - colors: black, charcoal, dark grey, beige, olive, blue, red, white
  - styles: rock, punk, post-punk, techwear, minimalist, minimalist rave,
    grunge, skate, workwear, utility, anime-inspired, dark streetwear
  - fits: oversized, boxy, baggy, wide-leg, loose, regular, straight, slim,
    skinny, cropped
  Real crawls broaden this, but the quiz should at least cover the sample
  vocabulary so the demo and a fresh install both produce non-empty feeds.
- **First-run detection without a schema change.** `seedIfEmpty`
  (`packages/db/src/seed.ts`) inserts `DEFAULT_PROFILE` when no profile
  exists. "First run" = the active profile still deep-equals
  `DEFAULT_PROFILE` (compare the profile fields, ignore `id`). Once the user
  finishes the quiz we replace it, so the gate naturally stops firing.
- **Existing plumbing, reused as-is.** `POST /api/profiles` creates from a
  `StyleProfileInput`; `POST /api/profiles/[id]/activate` activates;
  `DELETE /api/profiles/[id]` removes. The client pattern is
  `callApi` + `router.refresh()` (`components/profile/ProfileSwitcher.tsx`).
- Next.js in this repo is a modified build; read
  `node_modules/next/dist/docs/` before writing app code (per
  `apps/web/AGENTS.md`).

## Approaches considered

**1. Home-gated card + switcher reuse — chosen.**
On first run (active profile deep-equals the seeded default), the home
route renders the quiz card in place of the Looks feed. Finishing the quiz
creates a profile from the answers, activates it, deletes the untouched
seeded default, and the feed appears. The same quiz component is opened
from `ProfileSwitcher` ("New profile from quiz") for making further
profiles. One component serves both "feature on home" and "create or
select".
*Trade-off:* needs the first-run signal (handled by the deep-equal check).

**2. Onboarding route + home CTA.**
Home always shows the feed; a compact card at the top links to a dedicated
`/stylist` quiz route; the result creates and activates a profile and sends
the user back home.
*Rejected:* the feature becomes an entry point *on* home rather than the
home experience the user asked for, and the first feed is still someone
else's taste until they act.

**3. Quiz inside the ProfileForm sheet.**
"New profile" opens the quiz, which prefills the existing `ProfileForm`.
*Rejected:* most reuse, least new code, but it is barely visible on home
and does not satisfy "include this feature on the home".

## The how (decided)

### Flow

1. **Gate (server, home).** `app/page.tsx` loads context (active profile +
   candidates). A small helper `isSeededDefault(profile)` deep-compares the
   profile fields against `DEFAULT_PROFILE`. The quiz shows only when
   `isSeededDefault(active)`, it is the only profile, and the skip cookie is
   unset (see Resolved from review). Otherwise, render the feed unchanged.
2. **Quiz (client).** A multi-step, tap-first component. Proposed steps
   (builder may reorder; count is a target, not a contract):
   1. Department — men / women / all (drives `department`; filtering keys
      off it, `filter.ts:68`).
   2. Style vibes — multi-select chips from the style vocabulary, grouped so
      the list is not a wall (e.g. "Street / dark", "Minimal / utility",
      "Rock / grunge"). Selected → `styleTags`.
   3. Palette — multi-select color swatches from the color vocabulary →
      `palette`.
   4. Fits — top fit and trouser cut, tap one or two each → `topFits`,
      `trouserCuts`.
   5. Dealbreakers — a few common ones as toggles (e.g. "No skinny jeans",
      "No large logos") plus a free-text add → `exclusions`.
   6. Budget — a min/max range in SEK → `budgetMinSEK`, `budgetMaxSEK`.
   A name is auto-suggested from the top style tags (e.g. "Techwear
   minimal"), editable. Each step has Back/Next; the whole quiz has a
   "Skip for now" that leaves the default profile in place and shows the
   feed.
3. **Result card.** Before committing, show a summary styled as the "style
   card" (the kept parts of the mockup): a one-line style direction built
   from the chosen tags, the palette as swatches, and the recommended
   top/trouser fits. Buttons: "Use this profile" and "Back".
4. **Commit.** On confirm: `POST /api/profiles` with the derived
   `StyleProfileInput`, then activate it. On first run also `DELETE` the
   seeded default so the switcher is not cluttered. `router.refresh()`.

### Mapping module

A pure function in `packages/core` (e.g. `onboarding/quiz.ts`):
`quizAnswersToProfileInput(answers): StyleProfileInput`. It owns the quiz
option vocabulary (the curated tag lists above) and the name suggestion.
Pure and unit-testable; keeps UI free of tag logic and keeps the vocabulary
next to the engine that consumes it. Output validates against
`StyleProfileInputSchema`.

### Switcher reuse

Add a "New profile from quiz" action to `ProfileSwitcher` that opens the
same `<StyleQuiz />` (as a sheet/panel in that context) and, on finish,
creates + activates — without deleting anything.

## Left to the builder

- Exact step order, grouping of style chips, and visual layout of the quiz
  and result card (follow the app's existing dark, Tailwind, shadcn-style
  components; reuse `ProfileForm` controls where natural).
- Whether the quiz is a full-width home block, a stepper, or a sheet in the
  switcher context — pick what fits the shell.
- The default budget range shown before the user touches it.
- The exact dealbreaker presets.
- Accessibility details (focus order, labels), matching the care already in
  `layout.tsx` / `page.tsx`.

## Resolved from review

A builder review raised four points. Resolutions (the first three are my
calls; the fourth is the user's product decision):

1. **Gate scope.** The gate fires only on a genuine first run:
   `isSeededDefault(active)` **and** `listProfiles(db).length === 1`. A
   returning user who keeps the seeded profile, makes others, and switches
   back to it still sees the feed, not the quiz.
2. **"Skip for now" persistence.** A server component cannot read
   `localStorage`, so a client-only skip would re-trigger the quiz on every
   home load. Skip sets a server-readable cookie (`cookies()`), which the
   gate also checks. A cookie is not a new persistence layer or schema
   change. Skip therefore sticks across reloads; the quiz is still reachable
   from the switcher afterwards.
3. **Partial-failure on commit.** Order is create → activate new →
   delete seeded default (`DELETE` refuses to remove the last profile, so
   this order is the only safe one). If `activate` or `delete` fails after
   `create`, surface the error and leave the new profile in place for a
   retry rather than attempting a rollback. Acceptable: worst case is one
   extra profile the user can delete.
4. **Women on a fresh install (user decision: add women samples).** The
   bundled sample catalog is men/all only, so a woman finishing the quiz
   would get a near-empty first feed — defeating the on-ramp. Extend
   `scripts/build-sample-catalog.ts` with ~20–40 fictional `women` garments
   (and the women-oriented colour/style/fit vocabulary they imply), then
   regenerate `sample-catalog.json` with `pnpm samples` (deterministic).
   This also widens the quiz vocabulary for women. Keep every sample
   fictional, per that script's existing rules.

## Open questions settled as builder's choice

- Deep-equality helper location: `packages/core` (so both server and tests
  can use it) vs inline in `app/page.tsx`. Builder's call; `core` preferred.
- Exact set and styling of the new women sample garments, as long as they
  cover the quiz's women vocabulary and include a few off-palette/excluded
  pieces so filters have something to do (matching the men samples' intent).
