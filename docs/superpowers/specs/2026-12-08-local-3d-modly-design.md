# Local 3D via Modly — design

Date: 2026-12-08
Status: proposed

## Intent and why

Step 6 of the try-on studio ("View in 3D") turns the generated look image
into a `.glb` 3D model. Today that is done only through fal.ai's hosted
Trellis 2 endpoint, which bills the user's own fal.ai account about $0.30
per model and requires a fal.ai key.

We want a **local, free alternative** to that paid step, running on the
user's own computer, offered side by side with the paid Trellis path —
exactly as the look step (step 5) already offers an on-this-computer
engine next to the paid fal.ai image models.

The local engine is [Modly](https://github.com/lightningpixel/modly)
(MIT), a desktop app for image-to-3D mesh generation. We drive its
agent CLI; the user installs and runs Modly themselves, and stilindex
is pointed at it through an environment variable.

## Goals

- A user with Modly installed and running can build the step-6 `.glb`
  on their own machine, free, with no fal.ai key.
- The paid Trellis 2 path stays exactly as it is; local is an added
  choice, chosen by default when it can run (mirroring the look step).
- The 3D viewer, lighting presets, and download link work unchanged for
  a locally built `.glb`.
- Clear, actionable status when the local engine cannot run (Modly not
  configured, backend offline, no image-to-3D model installed).
- stilindex serves the local `.glb` from its own origin (same-origin),
  avoiding the unverified cross-origin load that `docs/tryon-status.md`
  flags for fal.ai-hosted meshes.

## Non-goals

- stilindex does **not** vendor, clone, install, or auto-update Modly.
  The user owns that install. (Contrast the sd-cli look engine, whose
  binary/weights stilindex pins via a manifest + install record.)
- stilindex does **not** launch Modly's Electron app or its backend. If
  the backend is not running, status says so and tells the user to start
  Modly. (Auto-start via Modly's `dev ensure-server` is a possible later
  follow-up.)
- No new 3D model runtime inside stilindex; Modly owns the model and its
  weights/extensions.
- No change to the look step (step 5) or the sd-cli engine.
- No machine-wide GPU lock shared between the local look engine and the
  local 3D engine. On a single studio page the client `runGuard` already
  serialises dress vs. build; cross-tab/engine coordination is out of
  scope for v1 (noted as a risk below).

## Anti-goals (would make this a failure even if it "works")

- Silently falling back to paid fal.ai when the local build fails. A
  local failure is shown as a local failure; the image is never sent to
  fal.ai behind the user's back. (Same rule the look step already holds,
  `Studio.tsx:200`.)
- Sending the user's photo/look image off the machine for the local path.
- A local option that appears usable but fails at build time because the
  backend is down or no model is installed — status must catch these
  up front.

## Constraints

- `apps/web` is a modified Next.js (see `apps/web/AGENTS.md`); consult
  `node_modules/next/dist/docs/` before writing route/code that touches
  framework APIs.
- Modly's agent CLI drives a **running** Modly backend. `generate`,
  `health`, and `model list` all require the backend to be up.
- Modly's HTTP schema is described by its README as not fully documented;
  we therefore go through the CLI (stable, JSON-on-stdout, built for
  agents), not raw HTTP — this is approach A, chosen below.
- Modly image-to-3D models come from extensions the user installs
  (Hunyuan3D Mini / Turbo / Fast, TripoSG, Trellis2 GGUF). Which one is
  installed is the user's choice; we must not hardcode a model id.

## Approaches considered

**A — Drive Modly's agent CLI against a running backend (CHOSEN).**
`python <modly>/tools/modly-cli/agent.py generate --image IN.png
--output OUT.glb`, with `health` and `model list` for status. Uses
Modly's official, agent-oriented interface; JSON on stdout; mirrors the
existing `sd-cli-engine.ts` shape almost one-to-one (status probe +
generate + failure classification). Trade-off: a Python subprocess per
build and a hard dependency on Modly being installed and running.

**B — Call Modly's FastAPI backend over HTTP directly**
(`POST /workflow-runs/from-image` + poll). No Python subprocess. But it
couples stilindex to an HTTP request/response schema the README calls
undocumented, so it is more fragile across Modly versions. Rejected:
fragility outweighs the saved subprocess.

**C — Run the image-to-3D model directly (Hunyuan3D/TripoSG), skip the
Modly app.** Lightest runtime, no Electron. But it is not "using Modly";
it reimplements Modly's model/weight/extension management and is far more
work. Rejected: contradicts "install Modly and point at it", and the
user explicitly chose A.

**Decision:** Approach A, with Modly user-installed and located via env.
Chosen by the user on 2026-12-08.

## The design

### Seam (mirrors `apps/web/lib/local-tryon/`)

New directory `apps/web/lib/local-3d/`:

- `engine.ts` — the seam.
  - `interface Local3dEngine { status(): Promise<Local3dStatus>;
    generate(input: Model3dInput): Promise<void>; }`
  - `Model3dInput { image: string /*abs PNG path*/; output: string
    /*abs .glb path*/; dir: string /*run scratch*/; signal: AbortSignal }`
  - `class Model3dError extends Error` carrying a `Local3dErrorCode`
    (reuse/extend `TryOnErrorCode`; add nothing the look step needs).
- `status.ts` — `Local3dStatus` union, same shape as
  `local-tryon/status.ts`: `{ usable: true; untested?: boolean }` or
  `{ usable: false; code: 'missing' | 'offline' | 'no-model' |
  'unsupported'; message: string }`, plus a short-lived cache like
  `local-tryon/status.ts`.
  - `missing`: `STILINDEX_MODLY_DIR` unset or the CLI not found there.
  - `offline`: CLI found but `health` says the backend is not up →
    "Start Modly, then reload."
  - `no-model`: backend up but `model list` has no installed image-to-3D
    model → "Install an image-to-3D model in Modly."
- `modly-engine.ts` — the concrete `Local3dEngine` (mirrors
  `sd-cli-engine.ts`): a `createModlyEngine(deps)` factory with injected
  `exec`, `paths`, and `env`, and a `realModlyEngine()` that wires the
  real machine. `status()` runs `health` then `model list`; `generate()`
  runs `generate --image … --output …`.
- `modly-cli.ts` — pure helpers (mirrors `sd-cli.ts`): `modlyArgs(input)`
  builds the CLI arg list; `classifyModlyFailure(stdout, stderr, exit)`
  maps CLI errors to a `Local3dErrorCode`.
- `select-engine.ts` — `realLocal3dEngine()` singleton on `globalThis`
  (+ `useLocal3dEngine()` for tests), exactly like
  `local-tryon/select-engine.ts`.
- `runs.ts` — a small one-job-at-a-time run manager for 3D (mirrors
  `local-tryon/runs.ts` but with the single-image→glb job): `start`,
  `get`, `cancel`, `glbPath`, `sweep`. Returns `busy` (HTTP 409) when a
  build is already running.

### Model choice

(Revised after the 2026-12-08 spike — see "Spike findings" below.)

- Modly's `model list` does **not** expose a capability/type/output field,
  so stilindex cannot classify which installed model is image-to-3D.
  Instead:
- Env `STILINDEX_MODLY_MODEL` (optional) names the Modly model id to use.
  If unset, stilindex passes `--model auto`, and Modly resolves it to its
  own active model. No model id is hardcoded.
- `status()` reports `no-model` when `model list` returns an empty
  `models` array (nothing installed) — confirmed live: with no extension
  installed, `model list` → `{ models: [], ok: true }`.

### Server routes (mirror `/api/tryon/local/runs`)

Under `apps/web/app/api/tryon/local/model/`:

- `POST /api/tryon/local/model` — body: the look image (multipart, like
  the look route takes the photo). Starts a run, returns `{ id }`; 409 if
  busy, 503 if the engine is not usable.
- `GET /api/tryon/local/model/[id]` — poll: `running` (with note) /
  `done` / `failed` (code + message).
- `DELETE /api/tryon/local/model/[id]` — cancel.
- `GET /api/tryon/local/model/[id]/glb` — serves the finished `.glb`
  (same-origin), `model/gltf-binary`.
- `GET /api/tryon/local/model/status` — `local3dStatus()`.

### Endpoint sentinel

`endpoints.ts`: add `LOCAL_MODEL_ENDPOINT = 'local:modly'`. Like
`LOCAL_LOOK_ENDPOINT`, it is never a fal.ai endpoint and is never added
to `ALLOWED_ENDPOINTS`, so the fal proxy never forwards it.

### Provider

Extend the local provider (`lib/tryon/local-provider.ts`) with a model
method, parallel to `dressFromPlan`:

- `buildModelFromImage(input: { image: Blob; signal?; onNote? }):
  Promise<{ glbUrl: string }>` — POSTs the image to
  `/api/tryon/local/model`, polls, returns
  `{ glbUrl: '/api/tryon/local/model/<id>/glb' }`.
- Its `estimateCostUSD` covers the `'model'` step at 0.

The fal `TryOnProvider.toModel` is unchanged.

### Studio UI (step 6)

- Read local-3d status on mount, alongside the existing look status
  (`local3d` state next to `local`).
- Add a model-engine radio in step 6, same pattern as the step-3 image
  model radio:
  - "On this computer — free, a few minutes" (+ "not yet tested on this
    kind of machine" when `untested`), shown when `local3d.usable`.
  - "{Trellis 2} — $0.30" (the current paid path).
  - Default to local when `local3d.usable`, else Trellis 2 (mirrors
    `Studio.tsx:107`).
- `buildModel()` branches on the chosen model engine (parallel to the
  `dress()` branch at `Studio.tsx:168`):
  - **local:** fetch the look image to a blob (it may be a fal URL or a
    local-look URL — both resolved client-side, as `lookIsLocal` already
    does for the fal path), call `localProvider.buildModelFromImage`,
    store the same-origin glb URL. No key required; cost 0; no
    upload-to-fal notice.
  - **Trellis 2:** the current `provider.toModel` path, unchanged,
    including the "image is uploaded to fal.ai" notice for local looks.
- The "Build the 3D model" button's `disabled`/cost/`hasKey` gate becomes
  engine-aware (local needs no key; the step-6 cost label shows $0.00 for
  local, $0.30 for Trellis).
- `Viewport` and the lighting presets (`Viewport.tsx`) are unchanged:
  they already take any `glbUrl` and light it client-side.
- Stop note wording gets a local variant ("Stopping ends the build on
  this computer").

### Config / docs

- `docs/configuration.md`: add `STILINDEX_MODLY_DIR` (path to the Modly
  checkout), `STILINDEX_MODLY_MODEL` (optional model id, else `--model
  auto`), `STILINDEX_MODLY_PYTHON` (optional python binary, default
  `python3`), `STILINDEX_MODLY_URL` (optional backend base URL, maps to
  Modly's `MODLY_API_URL`; default `http://127.0.0.1:8765`),
  `STILINDEX_MODLY_TIMEOUT_MS` (optional, default like the look step).
- `docs/tryon-status.md`: add a "Local 3D" section describing the Modly
  path, that it needs Modly installed + running + one image-to-3D model,
  that the `.glb` is served same-origin, and a test-coverage table like
  the look step's.

## What's left to the builder

- Exact Modly CLI invocation and the JSON shapes of `health`,
  `model list`, and `generate` output — confirm against the installed
  Modly (the README names the commands; field names should be read from
  real output, not guessed).
- The failure→code mapping in `classifyModlyFailure` (out-of-memory, no
  model, backend died mid-run, bad image).
- Run-folder layout, scratch cleanup, and `sweep` cadence — follow the
  look engine's `paths.ts`/`runs.ts` conventions.
- Multipart field name and size limits for the POST route — follow the
  look route's photo handling.
- Whether the step-6 engine radio shows only when `local3d.usable` or is
  always shown with the local option disabled + reason (follow the
  step-3 pattern: local shown only when usable, paid always shown).

## Spike findings (2026-12-08)

Modly was cloned to `~/Downloads/Projects/modly`, its light backend
(no PyTorch) installed in a venv, and the headless backend run
(`agent.py dev serve-api --detach`). Confirmed from source (file:line)
and live CLI:

- **`generate` is synchronous to the CLI.** `agent.py generate --image
  IN --output OUT.glb` starts a server run, polls internally to `done`,
  exports the mesh, then exits 0; errors print JSON and exit 1. This is
  the exact `sd-cli-engine` shape — no extra polling in stilindex.
- **Flags:** `--image` (required), `--output`, `--format` (default
  `glb`, also stl/obj/ply), `--model` (default `auto` → Modly's active
  model), `--timeout` (default 1800s, env `MODLY_CLI_TIMEOUT`),
  `--base-url`.
- **`.glb` is always available** via Modly's export (direct passthrough,
  `model/gltf-binary`). No conversion step needed.
- **`model list` exposes no type/capability/output field** (id, name,
  description, version, vram_gb, hf_repo, tags, downloaded, loaded,
  active). So no auto-classification; use `--model` env or `auto`.
  Empty install → `{ models: [], ok: true }` (confirmed live).
- **Backend address** is configurable: `MODLY_API_URL` env or
  `--base-url`; default `127.0.0.1:8765`. → stilindex exposes
  `STILINDEX_MODLY_URL`.
- **`health`** → `{ ok, base_url, health: { status: "ok", service:
  "modly" } }` (confirmed live); unreachable → `{ ok: false, code:
  "API_UNAVAILABLE" }` exit 1. No auto-start; headless start is
  `agent.py dev serve-api --detach` (runs `uvicorn main:app` in `api/`).
- **Not yet done end-to-end:** a real `generate` producing a `.glb`
  needs a heavy image-to-3D extension (PyTorch + weights, several GB);
  the host disk has ~29 GiB free (97% full), so this was not pulled. The
  contract above is confirmed from source + live CLI without it.

### Image hop for the local build (resolves builder Q4)

The browser's look URL may be a fal.media URL (fal-generated look) or
this app's own `/api/tryon/local/runs/<id>/image` (local look). Rather
than fetch cross-origin in the browser (fal CORS is uncertain), the local
model POST route takes the **look URL** and fetches the bytes
**server-side** (inbound to the machine, which the anti-goals permit),
reusing the look engine's `fetch-image` helper. Uniform for both look
kinds; no browser cross-origin fetch.

## Risks

- **GPU contention / no shared machine-wide lock.** If a Modly build and
  a local look run at once (two tabs, or another process), both hit the
  GPU. v1 relies on the per-page `runGuard` and Modly's own run
  serialisation. If this bites, a shared server-side lock across
  `local-tryon` and `local-3d` is the follow-up.
- **Backend lifecycle.** The user must start Modly. If they forget,
  status says `offline`; the paid path still works.
- **CLI/HTTP drift across Modly versions.** Mitigated by using the CLI
  and by reading real output shapes rather than guessing.
