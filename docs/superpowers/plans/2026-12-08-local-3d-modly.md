# Local 3D via Modly Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Modly as a free, local, on-this-computer alternative to the paid fal.ai/Trellis 2 step-6 "View in 3D" build, offered side by side with the paid path.

**Architecture:** Mirror the existing `apps/web/lib/local-tryon/` seam for the model step. A new `apps/web/lib/local-3d/` holds a `Local3dEngine` interface whose one implementation drives Modly's agent CLI (`python <modly>/tools/modly-cli/agent.py`). A one-job-at-a-time run manager drives it behind `/api/tryon/local/model/*` routes that serve the finished `.glb` same-origin. The browser local provider gains a `buildModelFromImage` method; the studio's step 6 gains a local/paid engine radio and branches `buildModel()` just as step 5 branches `dress()`.

**Tech Stack:** TypeScript, modified Next.js 16 (`apps/web`), Vitest, `@stilindex/parsers` (`realExec`/`Exec`/`RunnerError`), React + `@react-three/fiber` (viewer, unchanged).

**Spec:** `docs/superpowers/specs/2026-12-08-local-3d-modly-design.md`

## Global Constraints

- `apps/web` is a modified Next.js; consult `node_modules/next/dist/docs/` before writing route handlers. (apps/web/AGENTS.md)
- stilindex does NOT vendor, install, or launch Modly; it is located via `STILINDEX_MODLY_DIR`. (spec Non-goals)
- No model id is hardcoded; env `STILINDEX_MODLY_MODEL` optional, else pass `--model auto` (Modly resolves its active model). `model list` exposes no type field, so no classification. (spec Spike findings)
- `generate` is synchronous to the CLI (blocks, exits 0 with the `.glb` written) — the sd-cli mirror holds exactly. `.glb` is always available; no conversion. (spec Spike findings)
- Backend address via `STILINDEX_MODLY_URL` → Modly's `MODLY_API_URL`, default `http://127.0.0.1:8765`. (spec Spike findings)
- The look image reaches the local build as a URL fetched server-side, not a browser blob upload. (spec "Image hop", builder Q4)
- A local failure is shown as local; the image is NEVER sent to fal.ai as a fallback. (spec Anti-goals)
- The local `.glb` is served from stilindex's own origin. (spec Goals)
- Copy and code in English; microcommits, explicit per-file staging (user CLAUDE.md).
- No assistant attribution in commits.
- The model-step endpoint sentinel is never added to `ALLOWED_ENDPOINTS` (never forwarded by the fal proxy). (spec Endpoint sentinel)

## Review Focus

- **Modly backend down at build time** (not just at status check): the run must fail with a clear "Start Modly" message, not a raw stack trace — covered in Task 4 generate tests.
- **No / several installed image-to-3D models:** status must say `no-model` (none) or name the choices / require the env (several), never silently pick wrong — covered in Task 4 status tests.
- **Build produces no `.glb`** (CLI exits 0 but no output file): must fail `bad-answer`, not report done — covered in Task 4 and Task 5.
- **A fal-hosted look image fed to the local build:** the browser passes the look URL; the local route fetches it server-side (SSRF-guarded to same-origin + fal host); the route never sends anything back to fal — covered in Task 6 + Task 8.
- **Out-of-memory on the local GPU:** classified as `local-memory` with the "close other apps" message, not a generic failure — covered in Task 3.

---

### Task 1: Model-step endpoint sentinel

**Files:**
- Modify: `apps/web/lib/tryon/endpoints.ts`
- Test: `apps/web/lib/tryon/endpoints.test.ts` (create if absent)

**Interfaces:**
- Produces: `export const LOCAL_MODEL_ENDPOINT = 'local:modly'`

- [ ] **Step 1: Write the failing test** — `endpoints.test.ts`:
  - `LOCAL_MODEL_ENDPOINT` equals `'local:modly'`.
  - `ALLOWED_ENDPOINTS` does NOT include `LOCAL_MODEL_ENDPOINT`.
- [ ] **Step 2: Run** `pnpm test apps/web/lib/tryon/endpoints.test.ts` — expect FAIL (sentinel undefined).
- [ ] **Step 3:** Add `export const LOCAL_MODEL_ENDPOINT = 'local:modly'` to `endpoints.ts`, mirroring the `LOCAL_LOOK_ENDPOINT` comment ("never a fal.ai endpoint, so the proxy never forwards it").
- [ ] **Step 4: Run** the test — expect PASS.
- [ ] **Step 5: Commit** `feat(web): add the local 3D endpoint sentinel`.

---

### Task 2: Local 3D seam types, status, selector

**Files:**
- Create: `apps/web/lib/local-3d/engine.ts`, `apps/web/lib/local-3d/status.ts`, `apps/web/lib/local-3d/select-engine.ts`
- Test: `apps/web/lib/local-3d/status.test.ts`

**Interfaces:**
- Produces:
  - `interface Model3dInput { image: string; output: string; dir: string; signal: AbortSignal }` — `image` absolute PNG path, `output` absolute `.glb` path.
  - `class Model3dError extends Error { constructor(readonly code: TryOnErrorCode, message: string) }` (import `TryOnErrorCode` from `@/lib/tryon/provider`).
  - `interface Local3dEngine { status(): Promise<Local3dStatus>; generate(input: Model3dInput): Promise<void> }`
  - `type Local3dStatus = { usable: true } | { usable: false; code: 'missing' | 'offline' | 'no-model'; message: string }` (in `status.ts`). `missing` = no `STILINDEX_MODLY_DIR`/agent.py; `offline` = health unreachable; `no-model` = `model list` empty.
  - `function realLocal3dEngine(): Local3dEngine` and `function useLocal3dEngine(engine: Local3dEngine | undefined): void` (in `select-engine.ts`, on `globalThis.__stilindexEngine3d`).
  - `function local3dStatus(): Promise<Local3dStatus>` and `function resetLocal3dStatusCache(): void` (in `status.ts`), mirroring `local-tryon/status.ts`.

- [ ] **Step 1: Write the failing test** — `status.test.ts`, mirroring `local-tryon/status.test.ts`: `useLocal3dEngine` a stub whose `status()` returns a known value; assert `local3dStatus()` returns it and is cached (second call does not re-invoke); `resetLocal3dStatusCache()` clears it.
- [ ] **Step 2: Run** `pnpm test apps/web/lib/local-3d/status.test.ts` — expect FAIL (modules absent).
- [ ] **Step 3:** Write `engine.ts` (the three types above, doc comments mirroring `local-tryon/engine.ts`), `status.ts` (the union + cached `local3dStatus()` calling `realLocal3dEngine().status()`), and `select-engine.ts` (the singleton + `useLocal3dEngine`). `realLocal3dEngine()` returns `realModlyEngine()` from Task 4 — leave a thin forward import; it compiles once Task 4 lands. To keep this task self-contained, have `realLocal3dEngine()` lazily `require`/import `./modly-engine` only inside the factory body.
- [ ] **Step 4: Run** the test — expect PASS.
- [ ] **Step 5: Commit** `feat(web): add the local 3D engine seam`.

---

### Task 3: Modly CLI helpers (args + failure classification)

**Files:**
- Create: `apps/web/lib/local-3d/modly-cli.ts`
- Test: `apps/web/lib/local-3d/modly-cli.test.ts`

**Interfaces:**
- Produces:
  - `function modlyArgs(input: { agent: string; image: string; output: string; model: string; baseUrl?: string }): string[]` — the `agent.py` argv after the python binary. Global flags come first, then the subcommand: `[...(baseUrl ? ['--base-url', baseUrl] : []), 'generate', '--image', image, '--output', output, '--format', 'glb', '--model', model]`. `model` is the env value or the literal `'auto'` (never omitted; `auto` is Modly's default resolution).
  - `function classifyModlyFailure(stdout: string, stderr: string, exitCode: number): { code: TryOnErrorCode; message: string }` — maps out-of-memory → `local-memory` ("ran out of memory … close other apps"), backend-unreachable (`API_UNAVAILABLE`) → `local-missing` ("Start Modly, then try again."), else `bad-answer` (with exit code). The CLI prints `{ "ok": false, "code": "...", "message": "..." }` on stdout (confirmed in spike); parse that JSON first for the code, fall back to regex on stderr. Reuse regex style from `sd-cli.ts`.

- [ ] **Step 1: Write the failing test** — `modly-cli.test.ts`:
  - `modlyArgs` with `model: 'auto'`, no `baseUrl` → exactly `['generate', '--image', IN, '--output', OUT, '--format', 'glb', '--model', 'auto']`.
  - `modlyArgs` with `model: 'triposg'`, `baseUrl: 'http://127.0.0.1:8765'` → prepends `['--base-url', 'http://127.0.0.1:8765']` and uses `--model triposg`.
  - `classifyModlyFailure` on CLI JSON `{"ok":false,"code":"API_UNAVAILABLE",...}` → `local-missing`.
  - on an OOM stderr sample → `local-memory`.
  - on anything else with exit 1 → `bad-answer` and the message contains `1`.
- [ ] **Step 2: Run** `pnpm test apps/web/lib/local-3d/modly-cli.test.ts` — expect FAIL.
- [ ] **Step 3:** Implement `modly-cli.ts`. OOM string to widen against real Modly output if an extension is later installed; the fixtures above are the contract.
- [ ] **Step 4: Run** the test — expect PASS.
- [ ] **Step 5: Commit** `feat(web): add Modly CLI argument and failure helpers`.

---

### Task 4: Modly engine (status + generate)

**Files:**
- Create: `apps/web/lib/local-3d/modly-engine.ts`, `apps/web/lib/local-3d/paths.ts`
- Test: `apps/web/lib/local-3d/modly-engine.test.ts`

**Interfaces:**
- Consumes: `Local3dEngine`, `Model3dInput`, `Model3dError` (Task 2); `modlyArgs`, `classifyModlyFailure` (Task 3); `realExec`, `RunnerError`, `Exec` from `@stilindex/parsers`.
- Produces:
  - `interface Local3dPaths { root: string; runs: string }` and `function local3dPaths(dataDir?: string): Local3dPaths` (`<data>/local-3d`, `<data>/local-3d/runs`), mirroring `local-tryon/paths.ts` using `resolveDataDir` from `@stilindex/db`.
  - `interface ModlyEngineDeps { exec: Exec; python: string; agent: string | null; model: string; baseUrl?: string }` (`model` is the env value or `'auto'`).
  - `function createModlyEngine(deps: ModlyEngineDeps): Local3dEngine`
  - `function realModlyEngine(): Local3dEngine` — reads `STILINDEX_MODLY_DIR`, `STILINDEX_MODLY_MODEL` (else `'auto'`), `STILINDEX_MODLY_PYTHON` (default `python3`), `STILINDEX_MODLY_URL` on each call; `agent` = `join(dir, 'tools', 'modly-cli', 'agent.py')` when the dir and file exist, else `null`.

**status() logic** (two CLI calls, mirroring the spike-confirmed shapes):
- `agent === null` → `{usable:false, code:'missing', message:'Set STILINDEX_MODLY_DIR to your Modly checkout.'}`.
- Run `exec(python, [...baseUrlFlag, 'health'])`. Non-zero exit or parsed `ok:false` (code `API_UNAVAILABLE`) → `{usable:false, code:'offline', message:'Start Modly, then reload.'}`.
- Run `exec(python, [...baseUrlFlag, 'model', 'list'])`, parse `{ models: [...] }`. Empty array → `{usable:false, code:'no-model', message:'Install an image-to-3D model in Modly.'}`. Otherwise `{usable:true}`. (No classification: `model list` carries no type field; `--model auto`/the env id picks at build time.)

**generate() logic:** mirror `sd-cli-engine.generate`: `exec(python, modlyArgs({agent, image, output, model, baseUrl}), {timeoutMs: EXEC_BACKSTOP_MS, maxBytes, signal})`; `RunnerError` cancelled/timeout → `Model3dError('timeout', 'The build was stopped.')`; missing → `Model3dError('local-missing', 'Start Modly, then try again.')`; non-zero exit → `classifyModlyFailure(stdout, stderr, exitCode)` → `Model3dError`; finally `!existsSync(output)` → `Model3dError('bad-answer', 'Modly finished without a 3D model.')`.

- [ ] **Step 1: Write the failing test** — `modly-engine.test.ts`, using a fake `Exec` that returns canned stdout per argv (mirror `sd-cli-engine.test.ts`):
  - status: `agent:null` → `missing`.
  - status: health exec exit 1 (or stdout `{"ok":false,"code":"API_UNAVAILABLE"}`) → `offline`.
  - status: health ok, `model list` stdout `{"models":[],"ok":true}` → `no-model`.
  - status: health ok, `model list` with one entry → `usable:true`.
  - generate: exec exit 0 and the output file exists (temp dir) → resolves; argv includes `--model` and `--format glb`.
  - generate: exec exit non-zero with OOM stderr → `Model3dError` code `local-memory`.
  - generate: exec throws `RunnerError('timeout')` → `Model3dError` code `timeout`.
  - generate: exit 0 but no output file → `Model3dError` code `bad-answer`.
- [ ] **Step 2: Run** `pnpm test apps/web/lib/local-3d/modly-engine.test.ts` — expect FAIL.
- [ ] **Step 3:** Implement `paths.ts` and `modly-engine.ts` per the logic above. `baseUrlFlag` = `baseUrl ? ['--base-url', baseUrl] : []`. Parse the CLI JSON defensively (a small local helper), since stdout carries the `{ok, models}`/`{ok, health}` envelope confirmed in the spike.
- [ ] **Step 4: Run** the test — expect PASS.
- [ ] **Step 5: Commit** `feat(web): drive Modly for local 3D builds`.

---

### Task 5: Local 3D run manager

**Files:**
- Create: `apps/web/lib/local-3d/runs.ts`
- Test: `apps/web/lib/local-3d/runs.test.ts`

**Interfaces:**
- Consumes: `Local3dEngine`, `Model3dError` (Task 2); `local3dPaths` (Task 4); `realLocal3dEngine` (Task 2).
- Produces:
  - `type Model3dRunState = { id: string; status: 'running'; note: string } | { id: string; status: 'done' } | { id: string; status: 'failed'; code: TryOnErrorCode; message: string }`
  - `interface Model3dRunManager { start(input: { image: Uint8Array }): Model3dRunState | { busy: string }; get(id): Model3dRunState | null; cancel(id): boolean; glbPath(id): string | null; sweep(): void }`
  - `function createModel3dRunManager(deps: { engine: Local3dEngine; paths: Local3dPaths; now: () => number; timeoutMs: number; abandonAfterMs: number; keep?: number }): Model3dRunManager`
  - `function model3dRunManager(): Model3dRunManager` (globalThis singleton, `STILINDEX_MODLY_TIMEOUT_MS` or default 15·60_000) and `function useModel3dRunManager(m): void`
  - `const RUN_ID` (reuse the UUID regex; export or import from a shared spot).

**Logic:** mirror `local-tryon/runs.ts` but the input is one image. `start` writes `input.png` into the run dir, sets `current` (one at a time → `{busy}`), runs `execute`, which checks `engine.status().usable` (else fail `local-missing`), calls `engine.generate({ image: <dir>/input.png, output: <dir>/out.glb, dir, signal })`, verifies the `.glb` exists, returns `done`. Delete inputs (everything but `out.glb`) when a run ends and at start-up. `glbPath` returns `<dir>/out.glb` when done and present.

- [ ] **Step 1: Write the failing test** — `runs.test.ts`, mirroring `local-tryon/runs.test.ts` with a fake engine:
  - a successful run writing a fake `.glb` → state goes `running` → `done`, `glbPath` returns the file.
  - a second `start` while one runs → `{busy}`.
  - an engine that throws `Model3dError('local-memory', …)` → state `failed` with that code/message.
  - `cancel` aborts the running run → `failed`/stopped.
- [ ] **Step 2: Run** `pnpm test apps/web/lib/local-3d/runs.test.ts` — expect FAIL.
- [ ] **Step 3:** Implement `runs.ts`.
- [ ] **Step 4: Run** the test — expect PASS.
- [ ] **Step 5: Commit** `feat(web): run local 3D builds one at a time`.

---

### Task 6: Model-step routes

**Files:**
- Create: `apps/web/app/api/tryon/local/model/route.ts`, `apps/web/app/api/tryon/local/model/[id]/route.ts`, `apps/web/app/api/tryon/local/model/[id]/glb/route.ts`, `apps/web/app/api/tryon/local/model/status/route.ts`
- Test: `apps/web/app/api/tryon/local/model/route.test.ts` (and `[id]` as convenient), mirroring the existing local run route tests.

**Interfaces:**
- Consumes: `model3dRunManager`, `useModel3dRunManager`, `RUN_ID` (Task 5); `local3dStatus` (Task 2); `jsonError`/`parseWith` from `@/lib/server/http`; `sniffImageType` from `@/lib/server/owned-files`; a server-side image fetch (reuse/adapt `@/lib/local-tryon/fetch-image`); `z` from `zod`.
- Produces the HTTP contract the provider in Task 7 consumes:
  - `POST /api/tryon/local/model` — JSON `{ imageUrl: string }` (the look URL: this app's own `/api/tryon/local/runs/<id>/image` for a local look, or a fal.media URL for a fal look). The route fetches the bytes **server-side** (no browser cross-origin), validates the image type, and starts the run. 503 when `local3dStatus()` not usable; 400 on bad/unfetchable input; 502 when the fetch fails; 202 `{ id }`; 409 `{busy}`. Restrict `imageUrl` to http(s) and reject anything else (SSRF guard: allow only same-origin `/api/...` and the fal media host).
  - `GET /api/tryon/local/model/[id]` — `Model3dRunState` JSON; 404 unknown id; reject ids not matching `RUN_ID`.
  - `DELETE /api/tryon/local/model/[id]` — cancel.
  - `GET /api/tryon/local/model/[id]/glb` — the `.glb` bytes, `Content-Type: model/gltf-binary`; 404 when not done.
  - `GET /api/tryon/local/model/status` — `local3dStatus()` JSON.

- [ ] **Step 1: Write the failing test** — `route.test.ts` (mirror the local runs route test, `useModel3dRunManager` to inject a fake, fake the server-side fetch): POST `{imageUrl}` resolving to a valid PNG → 202 `{id}`; POST when status unusable → 503; POST with a busy manager → 409; POST with a non-http/disallowed-host `imageUrl` → 400; GET status returns the stub status.
- [ ] **Step 2: Run** `pnpm test apps/web/app/api/tryon/local/model/route.test.ts` — expect FAIL.
- [ ] **Step 3:** Implement the four route files, following `app/api/tryon/local/runs/route.ts` and its siblings. Read `node_modules/next/dist/docs/` for the route-handler + dynamic-segment signatures before writing.
- [ ] **Step 4: Run** the test — expect PASS; also `pnpm --filter @stilindex/web typecheck`.
- [ ] **Step 5: Commit** `feat(web): add the local 3D model routes`.

---

### Task 7: Local provider `buildModelFromImage`

**Files:**
- Modify: `apps/web/lib/tryon/local-provider.ts`
- Test: `apps/web/lib/tryon/local-provider.test.ts` (create if absent; mirror any existing provider test with a fake `fetch`)

**Interfaces:**
- Consumes: the Task 6 routes.
- Produces (extends `LocalProvider`):
  - `buildModelFromLook(input: { imageUrl: string; signal?: AbortSignal; onNote?: (note: string) => void }): Promise<{ glbUrl: string }>` — POSTs JSON `{ imageUrl }` to `/api/tryon/local/model`, polls `/api/tryon/local/model/<id>`, returns `{ glbUrl: '/api/tryon/local/model/<id>/glb' }`. 409 → `TryOnError('model','busy', …)`; 503 → `TryOnError('model','local-missing', …)`; 502 → `TryOnError('model','unreachable-image', …)`; failed poll → `TryOnError('model', state.code, state.message)`; network → `TryOnError('model','network', 'STILINDEX on this computer did not answer. Is it still running?')`.
  - `estimateCostUSD` accepts `'look' | 'model'`, both returning 0.

- [ ] **Step 1: Write the failing test** — fake `fetch`/`sleep`: POST 202 then poll `done` → resolves `{ glbUrl: '/api/tryon/local/model/<id>/glb' }`; poll `failed` with a code → throws `TryOnError` step `'model'` with that code; POST 409 → `busy`.
- [ ] **Step 2: Run** `pnpm test apps/web/lib/tryon/local-provider.test.ts` — expect FAIL.
- [ ] **Step 3:** Add `buildModelFromLook` and the `MODEL` route constant; widen `estimateCostUSD`. Reuse the `request`/`errorMessage`/poll structure already in the file.
- [ ] **Step 4: Run** the test — expect PASS.
- [ ] **Step 5: Commit** `feat(web): build the 3D model on this computer via the local provider`.

---

### Task 8: Studio step 6 — local/paid engine choice

**Files:**
- Modify: `apps/web/components/tryon/Studio.tsx`
- Modify: whichever client module exports `readLocalStatus` (add `readLocal3dStatus` beside it, fetching `/api/tryon/local/model/status`)

**Interfaces:**
- Consumes: `LOCAL_MODEL_ENDPOINT`, `MODEL_ENDPOINT` (endpoints); `browserLocalProvider().buildModelFromImage` (Task 7); `local3dStatus` shape (Task 2); `readLocal3dStatus` (this task).

- [ ] **Step 1:** Add `readLocal3dStatus()` (mirror `readLocalStatus`) returning `Local3dStatus`.
- [ ] **Step 2:** In `Studio`, add `const [local3d, setLocal3d] = useState<Local3dStatus | null>(null)` and a mount effect reading it (mirror the `readLocalStatus` effect at `Studio.tsx:121-129`). Add `const [chosenModelEndpoint, setModelEndpoint] = useState<string | null>(null)` and derive `modelEndpoint = chosenModelEndpoint ?? (local3d?.usable ? LOCAL_MODEL_ENDPOINT : MODEL_ENDPOINT.id)`.
- [ ] **Step 3:** Branch `buildModel()` (`Studio.tsx:207`): when `modelEndpoint === LOCAL_MODEL_ENDPOINT`, call `localProvider.buildModelFromLook({ imageUrl: look.value, signal, onNote: … })` — pass the look URL straight through (the route fetches it server-side; works for both a fal URL and a local-look URL, no browser blob fetch) — and store the returned same-origin `glbUrl`; else the current `provider.toModel` path, unchanged. A local failure is shown as-is (no fal fallback).
- [ ] **Step 4:** In the step-6 block (`Studio.tsx:363-384`): add an engine radio (shown when `local3d?.usable`) — "On this computer" (Free, a few minutes) vs. `MODEL_ENDPOINT.label` ($0.30) — mirroring the step-3 radio. Make the button `disabled` gate engine-aware: local → `!look.value || busy`; Trellis → `!look.value || busy || !hasKey`. Cost label: `$0.00`/"Free" for local, `$0.30` for Trellis. Show the "uploaded to fal.ai" notice only on the Trellis path. Add a local stop-note variant ("Stopping ends the build on this computer.").
- [ ] **Step 5:** Manual + type check: `pnpm --filter @stilindex/web typecheck` and `pnpm lint`. Verify in the browser (preview) that with `local3d` unusable the step is identical to today, and with a stubbed-usable status the radio appears and defaults to local. Commit `feat(web): offer the local 3D build in the studio`.

---

### Task 9: Config and docs

**Files:**
- Modify: `docs/configuration.md`, `docs/tryon-status.md`

- [ ] **Step 1:** `docs/configuration.md`: document `STILINDEX_MODLY_DIR`, `STILINDEX_MODLY_MODEL` (optional, else `--model auto`), `STILINDEX_MODLY_PYTHON` (default `python3`), `STILINDEX_MODLY_URL` (optional, default `http://127.0.0.1:8765`), `STILINDEX_MODLY_TIMEOUT_MS` (default 900000), beside the existing `STILINDEX_LOCAL_TRYON*` entries. Note the user must install Modly and have its backend running (`agent.py dev serve-api`).
- [ ] **Step 2:** `docs/tryon-status.md`: add a "Local 3D" section — Modly path, that it needs Modly installed + running + one image-to-3D model, that the `.glb` is served same-origin, and a short test-coverage table like the look step's.
- [ ] **Step 3: Commit** `docs: describe the local 3D (Modly) option`.

---

## Self-Review

- **Spec coverage:** seam (T2), engine/CLI (T3–T4), run manager (T5), routes same-origin glb (T6), provider (T7), studio radio + branch + default-local + no-fal-fallback (T8), endpoint sentinel not forwarded (T1), config + docs (T9), model auto-detect (T4). All spec sections map to a task.
- **Type consistency:** `Local3dEngine`/`Model3dInput`/`Model3dError` defined T2, used T4–T5; `Model3dRunManager`/`Model3dRunState` defined T5, used T6; `buildModelFromImage` defined T7, used T8; `LOCAL_MODEL_ENDPOINT` T1 used T8. Names consistent across tasks.
- **Review Focus:** all five lines have owning-task tests (T4 backend-down/no-model/no-output, T3 OOM, T8 fal-look-to-local).
- **Proportion:** signatures + test names, no full function bodies except argv/regex contracts; shorter than the code it describes.
