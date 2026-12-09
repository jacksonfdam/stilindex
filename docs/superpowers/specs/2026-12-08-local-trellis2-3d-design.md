# Local 3D try-on with TRELLIS.2 through ComfyUI

Design doc — 2026-12-08 (v2). Status: **awaiting approval. No code written yet.**

> **v2 supersedes v1.** v1 proposed a self-contained in-app install (uv venv,
> vendored hashed lock, in-app weight manifest, in-app gated-DINOv3 handling).
> After finding the **ComfyUI local-engine pattern** on `feat/local-tryon-comfy`
> and confirmed Apple-Silicon ComfyUI TRELLIS.2 nodes, the design pivots to match
> the project's established way of running heavy local models: talk to the user's
> own ComfyUI server over HTTP. This removes the entire install/licensing half of
> v1. The v1 reasoning is kept in git history.

## Intent and why

STILINDEX turns a dressed-look image into a 3D model the user can turn and zoom.
Today that step runs **only in the cloud** (`fal-ai/trellis-2`, $0.30/model, look
image leaves the machine). Every other try-on step already has a local path; this
closes the 3D hole with a **local alternative that runs TRELLIS.2 in the user's
own ComfyUI**, keyless and on-machine.

## The architecture it must match

`feat/local-tryon-comfy` already added a **ComfyUI engine** behind the 2D
`LocalEngine` seam:

- `comfy-client.ts` — a small HTTP client for a local ComfyUI (`systemStats`,
  `modelsFor`/`object_info`, `uploadImage`, `queuePrompt`, `history`, `view`,
  `interrupt`); base URL is the user's machine, `STILINDEX_COMFY_URL` (default
  `http://127.0.0.1:8188`).
- `comfy-workflow.ts` + `comfy-workflow.json` — a committed, **sentinel-templated**
  workflow graph (`applyWorkflow(inputs)`), explicitly a *starting point the user
  adapts to their ComfyUI node/model names*.
- `comfy-engine.ts` — implements the seam: `status()` checks the server is up and
  the model is present; `generate()` uploads the composed board, queues the
  workflow, polls `history`, fetches the output image.
- `select-engine.ts` — `STILINDEX_LOCAL_ENGINE` picks `comfy` (default) or
  `sd-cli`.

The 3D step is a **different operation** (dressed image → GLB) with **no local
seam today** — it lives only in the cloud `TryOnProvider.toModel`. So this adds a
new 3D seam whose backend is a ComfyUI TRELLIS.2 workflow, mirroring the comfy 2D
engine one-for-one.

## Why the licensing knot disappears

In v1 the app would have downloaded gated Meta DINOv3 weights, forcing the
mirror-vs-token decision. Here **the app downloads no weights and ships no model**
— it ships a workflow JSON template and HTTP calls. The user's ComfyUI install
owns Python/MLX, every weight, and the gated DINOv3 access (its own
`hf auth`/model-manager). STILINDEX redistributes nothing, so there is no
redistribution question to answer. The DINOv3 gate becomes the user's one-time
ComfyUI setup, exactly like the FLUX weights the 2D comfy engine already assumes.

## Goals

- A `LocalModelEngine` seam (`status()` + `generateModel(image → glb)`), mirroring
  the 2D `LocalEngine`, with a ComfyUI backend.
- A committed, sentinel-templated TRELLIS.2 image→3D workflow (a starting point
  the user adapts), plus env config for its node/model names, matching
  `comfy-workflow` conventions.
- A one-at-a-time run manager (timeout for minutes, abort via ComfyUI
  `interrupt`, GLB kept, input deleted), local routes serving the GLB to the
  existing viewer, and a studio choice of local vs cloud.
- The cloud `toModel` path and the `{ glbUrl }` viewer contract unchanged.

## Non-goals / anti-goals

- **Not** bundling, installing, or downloading a 3D model, Python, or any weight.
  ComfyUI is the user's to run and configure. If it isn't reachable or lacks the
  node, the engine reports that and the studio falls back to cloud.
- **Not** replacing the cloud path (stays default + fallback).
- **Not** a verified-against-a-real-server workflow. Like `comfy-workflow.json`,
  the template is a documented starting point; there is no bundled ComfyUI to test
  it against, so the JSON is adapted by the user and the docs say so.
- **Not** fast. TRELLIS.2 runs are minutes; the studio shows that at the choice
  point.

## Constraints

- Base branch: **`feat/local-tryon-comfy`** (it carries the comfy seam + the
  local-first Studio changes this builds on).
- Config via env, matching the 2D comfy engine: `STILINDEX_COMFY_URL` (shared),
  plus `STILINDEX_COMFY_MODEL_*` names for the TRELLIS loader/pipeline node and
  its output. No hardware gate in-app — ComfyUI owns the hardware; `status()` just
  reports reachable / node-present / not.
- Run timeout sized for minutes, env-overridable; abort calls ComfyUI
  `interrupt`.
- The GLB is fetched from ComfyUI (`/view` works for any file; the 3D output node
  reports a `.glb` filename under its own output key) and served from local disk
  to `GlbModel`/`Viewport`.
- English; microcommits with explicit file sets; no assistant attribution.

## Approaches considered

The engine family (ComfyUI + TRELLIS.2) is chosen. Two wiring options:

**A. New parallel 3D seam `LocalModelEngine` with a ComfyUI backend.** A sibling of
the 2D seam, its own workflow template, run manager, routes, and studio branch;
reuses `comfy-client.ts`. **Trade-off:** a little duplication of the run/route
scaffolding, but 2D and 3D stay independent and the proven comfy-client is reused.
**Recommended.**

**B. Extend the 2D `comfy-engine`/`LocalEngine` with a `generateModel` method.**
One engine, two operations. **Trade-off:** welds a GLB-producing 3D job onto the
PNG-producing 2D seam; different output type, different status question, different
studio step. Couples what should stay separable. Rejected.

**Chosen: A.**

## The design (approach A)

- **Seam** `apps/web/lib/local-model/engine.ts`: `LocalModelEngine { status():
  Promise<LocalModelStatus>; generateModel(input): Promise<void> }`;
  `ModelGenerateInput { image: string; output: string; dir: string; seed: number;
  signal: AbortSignal }`; `ModelEngineError(code: TryOnErrorCode, message)`.
  `LocalModelStatus` reuses the `usable` shape with codes
  `unreachable | no-node | bad-answer | unsupported`.
- **Workflow** `comfy-model-workflow.json` + `comfy-model-workflow.ts`
  (`applyModelWorkflow(inputs)` with sentinels `%IMAGE%`, `%SEED%`, and the
  node/model names from config). A documented starting-point graph for a
  ComfyUI TRELLIS.2 image→3D chain (loader → image-to-3D → export GLB).
- **Backend** `comfy-model-engine.ts`: `status()` = `systemStats()` reachable +
  the TRELLIS pipeline node present via `object_info`; `generateModel()` = upload
  the dressed PNG, `queuePrompt`, poll until the history has a `.glb` output,
  fetch it with `view`, write to `output`. A small `readModelOutput(baseUrl,
  promptId)` helper gathers `.glb` output refs without touching the 2D client's
  image-only `history`.
- **Run manager** `local-model/runs.ts`: one at a time, minutes-long
  env-overridable timeout, cancel → `interrupt()` + abort, input PNG deleted after
  each run and at start-up, last N GLBs kept.
- **Routes** `/api/tryon/local-model/{status, runs, runs/[id], runs/[id]/model}`:
  mirror the 2D local routes; serve the GLB (`model/gltf-binary`).
- **Client** `generateModelFromImage(image) → { glbUrl }`: a progress poller
  mirroring `local-provider.ts`'s `dressFromPlan`.
- **Studio**: at the `toModel` call, offer the local 3D path when the model engine
  is usable (minutes, free, on-machine) beside the cloud path; cloud is the
  default/fallback. When ComfyUI is unreachable or the node is missing, show that,
  don't silently cloud-fallback.
- **Testing**: unit tests with a stub ComfyUI client (status reachable/not/node
  missing; a run uploads→queues→polls→fetches a GLB; a failed/empty output →
  `ModelEngineError`; input deleted; one-at-a-time; cancel calls `interrupt`).
  No real ComfyUI in CI; a `verify:model` script runs one real generation by hand.

## What's left to the builder

- The exact ComfyUI TRELLIS node class names + output key for the template and
  the `object_info` presence check (adapted per the chosen node pack; documented
  as a starting point like the 2D workflow). Default env values can point at one
  common pack (e.g. the Apple-Silicon TRELLIS.2 MLX nodes) with docs on swapping.
- Whether the local-model routes stand alone or extend the 2D routes — mechanical.
- Final run timeout default.

## Open question for approval

v2 is smaller and matches the existing pattern; the one judgment left is which
ComfyUI TRELLIS node pack the committed template + default config should target
(builder picks a common one and documents swapping, as the 2D workflow does).
Approve v2 as written, or redirect, and I move to the revised plan.
