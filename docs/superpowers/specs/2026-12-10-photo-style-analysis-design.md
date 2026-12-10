# Photo style analysis & occasion profiles — design

Date: 2026-12-10
Status: awaiting approval (builder check folded in)

## Intent and why

Onboarding today is a text quiz (`StyleQuiz`): the shopper picks a department,
style tags, palette, fits, dealbreakers and budget by hand. We want the shopper
to instead upload a photo of themselves and receive a **style report card** —
face & presence read, hairstyle advice, grooming notes, recommended and
not-recommended clothing silhouettes, a colour palette with accents,
recommended and not-recommended accessories, style strengths and focus areas —
and have the app build **five occasion profiles** from it (Business/Office,
Smart Casual, Date Night, Weekend/Casual, Formal/Events) that then drive the
curated looks and browse.

Why: it turns a long manual quiz into a one-step, personalised onboarding and
gives the shopper concrete, visual guidance instead of abstract tag-picking.

The product's defining promise is local-first: *"Everything runs on this
computer… nothing is uploaded unless you later choose a cloud model in the
Try-on Studio."* The analysis must honour that — **the photo never leaves the
machine.**

## Goals

- A photo-upload onboarding path that produces a structured style report card
  and shows it to the shopper.
- Build five occasion `StyleProfile`s from the analysis, saved to the local db,
  one of them active.
- Run the analysis entirely on-device via a local vision model hosted by
  **Ollama** (`localhost:11434`).
- Keep the existing text quiz as the fallback when no local model is present.
- Tests at every level (core logic, API routes, derivation, parsing).

## Non-goals

- Cloud analysis of any kind (no fal.ai, no LLM API for the photo).
- Body measurements, size recommendation, or try-on changes.
- Persisting the shopper's face beyond what the analysis run needs.
- Re-generating the report automatically; it is a deliberate onboarding action.

## Anti-goals (failure even if it "works")

- The photo, or any crop of it, being sent to any remote host.
- Presenting inferred protected attributes (gender, ethnicity, age) as fact, or
  surfacing them at all beyond the one department choice the shopper can correct.
- Blocking or breaking the app when Ollama or the model is absent — it must
  degrade cleanly to the text quiz.

## Constraints

- **Next.js 16** in `apps/web` — read `node_modules/next/dist/docs/` before
  writing route/server code; conventions differ from older Next.
- Local-first: no new remote dependency; Ollama is localhost-only.
- `run.sh` targets Bash 3.2; the app ships **no `.py` file** (the 3D engine
  passes python source via `python -c`). Ollama needs none of this — it is an
  HTTP service — which is one reason it is the chosen host.
- Vitest at all levels; the engine boundary must be mockable like
  `local-provider`/`local-3d` (dependency-injected `fetch`).
- `StyleProfile` / `Department` schema in `packages/core` is the integration
  point; profiles are stored by `@stilindex/db`.

## Approaches

### Local vision host (decided)

- **Ollama (chosen).** Drive a local Ollama vision model (default
  `llama3.2-vision`, overridable by `STILINDEX_ANALYSIS_MODEL`) over its HTTP
  API. Detect by pinging `localhost:11434` and checking the model is pulled.
  Easiest install for users, structured/JSON output, and it slots into the
  existing "local engine over HTTP" shape without shipping python.
- *Rejected — Python venv + VLM.* Mirrors the Hunyuan 3D engine, but multi-GB
  model downloads and a heavy venv setup for every shopper; far more install
  friction than Ollama for the same result.
- *Rejected — in-browser WebGPU (transformers.js).* Zero install, but the
  models small enough to ship are too weak for a reliable detailed style report,
  and downloads are large and slow.

### Analysis shape (decided as part of the chosen approach)

The VLM is asked once for a single **structured JSON** report matching a Zod
schema in `packages/core`. We validate and repair (one retry on malformed
JSON); on persistent failure we surface a clean error and keep the text quiz.
The five occasion profiles are **derived in TypeScript** from that report
(deterministic, testable), not asked of the model — the model reads the person,
our code maps that to profiles using the existing vocabularies.

## The how — decided

1. **Core (`packages/core/src/analysis/`)**
   - `report.ts`: `StyleReportSchema` (Zod) — the report card's structured
     fields, every tag drawn from the canonical vocabularies
     (`STYLE_VOCAB`, `COLOR_VOCAB`, fit lists) so each emits a real filter.
   - `occasions.ts`: `OCCASIONS` (the five) and
     `deriveOccasionProfiles(report, department) → StyleProfile[]` — maps the
     report's palette → `palette`, silhouettes → `topFits`/`trouserCuts`,
     not-recommended → `exclusions`, with per-occasion formality/budget tweaks.
   - Unit-tested against fixtures.

2. **Web engine (`apps/web/lib/local-analysis/`)**
   - `ollama.ts`: a thin, `fetch`-injected client (detect, generate-with-image).
   - `prompt.ts`: the report prompt (the schema described to the model).
   - `runs.ts`: a run manager mirroring `local-3d/runs.ts`
     (start → poll → result), one run at a time.
   - `status.ts`: detect Ollama + model, used by the onboarding UI to decide
     whether to offer the photo path.

3. **API (`apps/web/app/api/analysis/local/`)**
   - `status/route.ts` — is local analysis available?
   - `runs/route.ts` (POST photo → id), `runs/[id]/route.ts` (poll/DELETE),
     `runs/[id]/report/route.ts` (the finished report JSON).
   - Photo handling reuses `lib/tryon/images.ts` (`checkPhoto`, re-encode).

4. **Onboarding UI (`apps/web/components/onboarding/`)**
   - A **client** component probes `/api/analysis/local/status` on mount (the
     try-on/local-3d pattern: lazy, client-side, uncached) and offers the photo
     step; otherwise it renders the existing quiz. The server feed is never made
     to ping Ollama.
   - Photo step: upload → progress → **report card** view → confirm step
     (department men/women/all + a budget range) → "Create my profiles".
   - Reuses the local-first copy already in `StyleQuiz`/`StyleIndexPanel`.
   - Department & budget come from the shopper, not the photo — we do **not**
     infer or assert gender/age from the image.
   - On confirm: create the five profiles via the profiles API, activate one,
     `router.refresh()`.

5. **Persistence**
   - The five derived profiles are stored as ordinary `StyleProfile`s.
   - The raw report card is its **own row** (an `analysis_run`), **not** a column
     on a profile. The five profiles carry its `analysisId`. Re-show reads the
     latest run, so it survives activating any occasion and deleting profiles.
     The photo itself is **not** persisted.

6. **`run.sh` / docs**
   - No hard dependency added. A note tells the shopper that the photo report
     needs Ollama + a vision model; absence just keeps the text quiz.

## Builder-check resolutions (calls made after review)

- **Report ↔ profiles storage (Q1).** The report is its own `analysis_run` row;
  the five profiles reference its `analysisId`; re-show reads the latest run. It
  does not live on the active-profile row, so switching occasion or deleting a
  profile never orphans or loses it.
- **Budget source (Q2).** No budget signal from a photo, so the confirm step
  keeps one budget-range input, seeded with the quiz default (500–3000 SEK).
  `deriveOccasionProfiles(report, { department, budget })` applies per-occasion
  tweaks to that base. *(Worth your veto — see hand-over.)*
- **Availability check (Q3).** Client-side probe on mount, mirroring try-on /
  local-3d; never a server-side gate on the feed render.
- **Vocab vs free text (Q4).** Advice fields (face/presence, hair, grooming,
  accessory prose) are **free text**. Only the profile-feeding fields are
  vocab-locked: `palette → COLOR_VOCAB`, silhouettes → `topFits`/`trouserCuts`,
  not-recommended → `exclusions`. The palette carries both a rich display form
  and a `COLOR_VOCAB`-mapped subset used for derivation.
- **Protected attributes (Q5).** The schema has no gender/ethnicity/age fields;
  Zod strips unknown keys, so a volunteered attribute is dropped, not rendered
  and not a retry trigger. The only identity input is the shopper's own
  department choice. This is a deterministic, testable guard, not prompt hope.

## Left to the builder

- Exact `StyleReport` field set and the model prompt wording (within the schema
  shape above).
- The precise mapping table in `deriveOccasionProfiles` (which silhouettes/
  palette each occasion leans to, budget deltas).
- db storage detail for the stored report (column vs side table), following the
  existing migration/seed conventions.
- Report-card component layout (the reference image is the north star, not a
  pixel spec).
- Detection/version specifics of the Ollama API calls (read Ollama's current
  HTTP API).
