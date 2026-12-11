# Photo style analysis & occasion profiles — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn an onboarding photo into a local-only style report card and five occasion `StyleProfile`s, analysed by an Ollama vision model.

**Architecture:** A local Ollama vision model is driven over HTTP, mirroring the existing `lib/local-3d` engine pattern (detect → start run → poll → result). The model returns one structured JSON report; TypeScript derives the five occasion profiles deterministically. The raw report is stored as its own `analysis_run` row referenced by the profiles. Onboarding gains a client-gated photo path that falls back to the existing text quiz.

**Tech Stack:** TypeScript, Zod, Next.js 16 (App Router), better-sqlite3 (via `@stilindex/db`), Vitest, Ollama HTTP API.

**Spec:** `docs/superpowers/specs/2026-12-10-photo-style-analysis-design.md`

## Global Constraints

- Next.js 16 in `apps/web` — read `node_modules/next/dist/docs/` before route/server code.
- Local-first: the photo and all analysis stay on-device; Ollama is `localhost:11434` only. No remote call, ever.
- Ship no `.py`; Ollama is HTTP, so no driver source is needed.
- Vitest at all levels; every engine/network boundary is dependency-injected `fetch` so tests never hit Ollama.
- All code, comments, copy in English.
- Default model `llama3.2-vision`, overridable by `STILINDEX_ANALYSIS_MODEL`.
- No protected-attribute (gender/ethnicity/age) fields in the report schema; the only identity input is the shopper's department choice.
- Microcommits: one focused change per commit, explicit file staging, no assistant attribution.

## Review Focus

- **Malformed / non-JSON model output** — the VLM returns prose or truncated JSON; parse must retry once then fail cleanly to the quiz, never throw to the user. (Task 4)
- **Model volunteers gender/age/ethnicity** — extra keys must be silently dropped by the schema, not rendered, not a retry trigger. (Task 1)
- **Ollama reachable but model not pulled** — status must report "not available" distinctly from "Ollama down", so the UI message is right and the feed never breaks. (Task 5)
- **Report tags outside the vocabularies** — palette/silhouette/exclusion tags the model invents must be filtered to canonical vocab before derivation, so every tag emits a real filter and no empty-filter profile ships. (Task 2)
- **Oversized / wrong-type photo upload** — the run route must reject with `checkPhoto` before anything reaches Ollama. (Task 6)

---

### Task 1: Core — report schema

**Files:**
- Create: `packages/core/src/analysis/report.ts`
- Test: `packages/core/src/analysis/report.test.ts`
- Modify: `packages/core/src/index.ts` (add `export * from './analysis/report';`)

**Interfaces:**
- Produces: `StyleReportSchema` (Zod), `type StyleReport`. Shape:
  - `scoreOutof100: number` (0–100)
  - `styleDirection: { title: string; summary: string }`
  - `facePresence: string[]` (free-text trait chips)
  - `hair: { recommended: {label:string; note:string}[]; avoid: {label:string; note:string}[] }`
  - `grooming: { label: string; note: string }[]`
  - `silhouettes: { recommended: {label:string; note:string}[]; avoid: {label:string; note:string}[] }`
  - `palette: { neutrals: ColorSwatch[]; accents: ColorSwatch[] }` where `ColorSwatch = { name: string; hex: string; vocab: string | null }` (`vocab` is a `COLOR_VOCAB` member or null)
  - `accessories: { recommended: {label:string; note:string}[]; avoid: {label:string; note:string}[] }`
  - `strengths: string[]`, `focusAreas: string[]`, `goldenRule: string`
  - The object uses Zod's default strip (no `.passthrough()`), so unknown keys (e.g. a `gender` the model adds) are dropped.

- [ ] **Step 1: Write the failing test** — `report.test.ts`: (a) a full valid object parses; (b) an object with an extra `gender: 'male'` key parses and the result has no `gender` property; (c) `scoreOutof100: 140` fails.
- [ ] **Step 2: Run, verify it fails** — `pnpm vitest run packages/core/src/analysis/report.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `StyleReportSchema` / `StyleReport` in `report.ts` per the shape above; add the index export.
- [ ] **Step 4: Run, verify pass.**
- [ ] **Step 5: Commit** (`feat(core): add the style report schema`).

---

### Task 2: Core — occasion derivation

**Files:**
- Create: `packages/core/src/analysis/occasions.ts`
- Test: `packages/core/src/analysis/occasions.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**
- Consumes: `StyleReport` (Task 1); `StyleProfileInput`, `Department`, `COLOR_VOCAB`, `TOP_FIT`/trouser fit vocab, `DEFAULT_PROFILE` (core).
- Produces:
  - `OCCASIONS: readonly { key: string; label: string; budget: {minSEK:number; maxSEK:number}; styleLean: string[] }[]` — the five: Business/Office, Smart Casual, Date Night, Weekend/Casual, Formal/Events, with per-occasion budget bands and style leanings.
  - `deriveOccasionProfiles(report: StyleReport, opts: { department: Department; budget: { minSEK: number; maxSEK: number } }): StyleProfileInput[]` — one per occasion, length 5.
    - `palette` = report palette `vocab` members (non-null), filtered to `COLOR_VOCAB`, deduped.
    - `exclusions` = report `silhouettes.avoid` + `accessories.avoid` labels, lowercased.
    - `topFits`/`trouserCuts` = report `silhouettes.recommended` labels filtered to the fit vocabularies, plus the occasion's leanings.
    - `budgetMinSEK/MaxSEK` = `opts.budget` scaled by the occasion band.
    - `name` = occasion label; `department` = `opts.department`; `age/heightCm/weightKg` = null; `proportions` = ''.

- [ ] **Step 1: Write the failing test** — `occasions.test.ts` with a fixture `StyleReport`: (a) returns exactly 5 profiles with the occasion labels as names; (b) an invented palette vocab like `'chartreuse'` is dropped, a real `'navy'` is kept; (c) a `silhouettes.avoid` label appears in each profile's `exclusions`; (d) every returned profile passes `StyleProfileInputSchema`.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** `OCCASIONS` and `deriveOccasionProfiles` per interface; add index export.
- [ ] **Step 4: Run, verify pass.**
- [ ] **Step 5: Commit** (`feat(core): derive occasion profiles from a style report`).

---

### Task 3: DB — analysis_run storage

**Files:**
- Create: `packages/db/src/analysis.ts`
- Test: `packages/db/src/analysis.test.ts`
- Modify: `packages/db/src/connection.ts` (append one `CREATE TABLE analysis_runs` migration string to `MIGRATIONS`), `packages/db/src/index.ts` (export).

**Interfaces:**
- Consumes: `Db`, `StyleReport` (core).
- Produces:
  - `saveAnalysisRun(db: Db, report: StyleReport): string` — inserts a row (`id` uuid, `report` json text, `createdAt`), returns the id.
  - `latestAnalysisRun(db: Db): { id: string; report: StyleReport; createdAt: string } | null` — newest row, report re-parsed with `StyleReportSchema`.
  - Table: `analysis_runs (id TEXT PRIMARY KEY, report TEXT NOT NULL, created_at TEXT NOT NULL)`.
- Note: profiles reference the run by storing nothing extra for v1 — `latestAnalysisRun` is the re-show source. (No profile-schema change; keeps the StyleProfile contract intact.)

- [ ] **Step 1: Write the failing test** — `analysis.test.ts` (use the in-memory db test helper used by `profiles.test.ts`): save a report, `latestAnalysisRun` returns it parsed; a second save makes `latestAnalysisRun` return the newer one.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** the migration + `saveAnalysisRun`/`latestAnalysisRun`; export.
- [ ] **Step 4: Run, verify pass** (and the existing `connection.test.ts` still passes — migration count moved).
- [ ] **Step 5: Commit** (`feat(db): store style analysis runs`).

---

### Task 4: Web lib — Ollama client, prompt, parser

**Files:**
- Create: `apps/web/lib/local-analysis/ollama.ts`, `prompt.ts`, `parse.ts`
- Test: `apps/web/lib/local-analysis/ollama.test.ts`, `parse.test.ts`

**Interfaces:**
- Consumes: `StyleReportSchema` (core).
- Produces:
  - `prompt.ts`: `ANALYSIS_PROMPT: string` — instructs the model to return only JSON matching the report shape, drawing palette/silhouette/exclusion tags from the given vocab lists (listed inline), and to omit any gender/age/ethnicity.
  - `ollama.ts`: `interface OllamaDeps { fetch?: typeof fetch; baseUrl?: string; model?: string }`; `createOllama(deps): { analyze(photoJpegBase64: string, signal?: AbortSignal): Promise<string>; listModels(): Promise<string[]> }`. `analyze` POSTs `/api/generate` with `images:[base64]`, `format:'json'`, `stream:false`; returns the raw `response` string.
  - `parse.ts`: `parseReport(raw: string): { ok: true; report: StyleReport } | { ok: false }` — `JSON.parse` + `StyleReportSchema.safeParse`; returns `ok:false` on any failure.

- [ ] **Step 1: Write failing tests** — `parse.test.ts`: valid JSON string → `ok:true`; prose/truncated string → `ok:false`; JSON with extra `gender` key → `ok:true` and no `gender`. `ollama.test.ts` with an injected `fetch`: `analyze` sends base64 + model and returns `response`; `listModels` maps the `/api/tags` payload to names.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** the three files.
- [ ] **Step 4: Run, verify pass.**
- [ ] **Step 5: Commit** (`feat(web): add the local Ollama analysis client`).

---

### Task 5: Web lib — status + run manager

**Files:**
- Create: `apps/web/lib/local-analysis/status.ts`, `runs.ts`
- Test: `apps/web/lib/local-analysis/status.test.ts`, `runs.test.ts`

**Interfaces:**
- Consumes: `createOllama`, `parseReport` (Task 4); `saveAnalysisRun` (Task 3); `StyleReport`.
- Produces:
  - `status.ts`: `type AnalysisStatus = { available: true; model: string } | { available: false; reason: 'ollama-down' | 'model-missing' }`; `analysisStatus(deps?): Promise<AnalysisStatus>` — `listModels` fails → `ollama-down`; model not in list → `model-missing`; else available. Negative results are **not** cached (mirror `resetLocal3dStatusCache`'s intent).
  - `runs.ts`: a run manager mirroring `local-3d/runs.ts`: `createAnalysisRunManager(deps)` with `start(photo: Buffer): string`, `poll(id): AnalysisRunState`, `cancel(id)`, where `AnalysisRunState = {status:'running'} | {status:'done'; runId:string} | {status:'failed'; message:string}`. One run at a time; on model success it calls `saveAnalysisRun` and exposes the stored run id. Plus the singleton `analysisRunManager()`.

- [ ] **Step 1: Write failing tests** — `status.test.ts`: injected client where `listModels` throws → `ollama-down`; returns `['llava']` but model is `llama3.2-vision` → `model-missing`; includes the model → available. `runs.test.ts`: a start→poll cycle with injected ollama+save reaches `done` with the saved run id; a parse failure reaches `failed`; a second `start` while running throws busy.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Run, verify pass.**
- [ ] **Step 5: Commit** (`feat(web): add the local analysis status and run manager`).

---

### Task 6: API routes

**Files:**
- Create: `apps/web/app/api/analysis/local/status/route.ts`, `runs/route.ts`, `runs/[id]/route.ts`, `runs/[id]/report/route.ts`, `profiles/route.ts`
- Test: `apps/web/app/api/analysis/local/runs/runs.test.ts`, `profiles/route.test.ts`

**Interfaces:**
- Consumes: `analysisStatus`, `analysisRunManager`, `latestAnalysisRun`, `deriveOccasionProfiles`, `createProfile`, `setActiveProfile`, `checkPhoto`.
- Produces (HTTP):
  - `GET status` → `AnalysisStatus`.
  - `POST runs` (multipart `photo`) → `{id}`; rejects with 400 via `checkPhoto` before Ollama; 409 when busy; 503 when unavailable. Follows the `api/tryon/local/runs` route shape.
  - `GET runs/[id]` → `AnalysisRunState`; `DELETE runs/[id]` cancels.
  - `GET runs/[id]/report` → the parsed `StyleReport`.
  - `POST profiles` (body `{ department, budget }`, zod-validated) → reads `latestAnalysisRun`, `deriveOccasionProfiles`, `createProfile` ×5, `setActiveProfile` on the first, returns `{ activeId, count: 5 }`.

- [ ] **Step 1: Write failing tests** — `runs.test.ts`: oversized/wrong-type photo → 400 (no Ollama call); a good photo with injected manager → `{id}`. `profiles/route.test.ts`: with a saved run, POST creates 5 profiles and activates one (assert via `listProfiles`/`getActiveProfile`).
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** the five routes (read `node_modules/next/dist/docs/` for the Route Handler + multipart conventions first).
- [ ] **Step 4: Run, verify pass.**
- [ ] **Step 5: Commit** (`feat(web): add the local analysis API routes`).

---

### Task 7: Onboarding UI

**Files:**
- Create: `apps/web/components/onboarding/PhotoAnalysis.tsx` (client), `ReportCard.tsx`
- Modify: `apps/web/components/onboarding/StyleQuiz.tsx` (entry), `apps/web/app/page.tsx` (render the photo path), `apps/web/lib/tryon/images.ts` reused for re-encode.
- Test: a component test for the derive-confirm wiring if a test harness exists for client components; otherwise a `lib` unit test for the small view-model helper that maps a report to card sections.

**Interfaces:**
- Consumes: `/api/analysis/local/status`, `/api/analysis/local/runs*`, `/api/analysis/local/profiles`; `reencodePhoto`, `checkPhoto`; `StyleReport`, `OCCASIONS`.
- Produces: a client flow — probe status on mount; if unavailable render `StyleQuiz` (unchanged path); if available: upload → progress (poll) → `ReportCard` → confirm (department radio + budget range, seeded 500–3000) → POST profiles → `router.refresh()`.

- [ ] **Step 1:** Write a unit test for a pure helper `reportToCardSections(report): Section[]` (so the card has a tested view-model), covering empty `avoid` lists.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** the helper, `ReportCard`, `PhotoAnalysis`, and wire into `page.tsx` behind the client probe. Keep the local-first copy from `StyleQuiz`.
- [ ] **Step 4: Verify** — `pnpm vitest run apps/web`; then preview: upload flow reaches the card and creates profiles (or, with Ollama absent, the quiz still renders).
- [ ] **Step 5: Commit** (`feat(web): add the onboarding photo analysis path`).

---

### Task 8: run.sh note + docs

**Files:**
- Modify: `run.sh` (a non-fatal note that the photo report needs Ollama + a vision model), `docs/configuration.md` (the `STILINDEX_ANALYSIS_MODEL` env + Ollama setup).

- [ ] **Step 1:** Add the note/env docs (no code path change; absence already falls back to the quiz).
- [ ] **Step 2: Verify** `./run.sh` still starts (or `bash -n run.sh` if a full run is heavy).
- [ ] **Step 3: Commit** (`docs: note the local photo analysis setup`).

---

## Self-review notes

- Spec coverage: report card (T1), five occasion profiles (T2), local storage (T3), Ollama local engine (T4/T5), API (T6), onboarding photo path + fallback (T7), setup (T8). All covered.
- Review Focus items each land in a task's tests (malformed JSON T4, protected-attr strip T1, status reasons T5, vocab filtering T2, photo rejection T6).
- Type names consistent across tasks: `StyleReport`, `AnalysisStatus`, `AnalysisRunState`, `deriveOccasionProfiles`, `saveAnalysisRun`/`latestAnalysisRun`.
