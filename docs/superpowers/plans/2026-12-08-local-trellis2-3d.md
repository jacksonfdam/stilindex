# Local TRELLIS.2 behind the local-3d seam — Plan (v3)

> Inline execution (superpowers:executing-plans). Checkbox steps.
> **v3** supersedes v2: the `apps/web/lib/local-3d/` subsystem already exists (Modly backend). This adds a **ComfyUI/TRELLIS.2 engine behind the existing `Local3dEngine` seam** + an env switch. Reuses the existing run manager, routes, status, and provider. ~4 files.

**Goal:** Let a user run TRELLIS.2 in their own ComfyUI as a local 3D engine, selectable instead of Modly, behind the existing `local-3d` seam.

**Base:** worktree `.claude/worktrees/trellis3d`, branch `feat/local-tryon-3d-trellis` off `feat/local-tryon-3d`.

## The existing seam (do not change it)

```ts
// apps/web/lib/local-3d/engine.ts
interface Model3dInput { image: string; output: string; dir: string; signal: AbortSignal }
class Model3dError extends Error { code: TryOnErrorCode }
interface Local3dEngine { status(): Promise<Local3dStatus>; generate(input: Model3dInput): Promise<void> }
// apps/web/lib/local-3d/status.ts
type Local3dStatus = { usable:true } | { usable:false; code:'missing'|'offline'|'no-model'; message:string }
```
Map: unreachable → `offline`, TRELLIS node/model absent → `no-model`.

## Global Constraints

- Reuse `apps/web/lib/local-tryon/comfy-client.ts` (do not fork). Add only a `.glb` output reader.
- Env: `STILINDEX_COMFY_URL` (default `http://127.0.0.1:8188`); `STILINDEX_LOCAL_3D_ENGINE` (`modly` default | `comfy`); `STILINDEX_COMFY_3D_NODE`/`_INPUT`/`_OUTPUT_EXT` (`.glb`).
- `Model3dInput` carries no seed; the engine picks a per-run seed.
- Committed workflow JSON is a documented starting point, not server-verified.
- No in-app model/weight/Python install.
- English; microcommits with explicit file sets; no assistant attribution.

## Review Focus

- ComfyUI unreachable / node missing → `offline` / `no-model` with a fix message (Task 2); selector returns comfy only when selected (Task 3).
- Run yields no `.glb` → `Model3dError('bad-answer')` (Task 1 reader + Task 2).
- Cancel/timeout → abort reaches `interrupt()`; `Model3dError('timeout')` (Task 2).
- Output reader returns `null` while queued, ref once `.glb` appears (Task 1).

---

### Task 1: Workflow template, config, GLB output reader

**Files:** Create `comfy-trellis-workflow.json`, `comfy-trellis-workflow.ts`, `comfy-trellis-config.ts`, `comfy-trellis-output.ts` under `apps/web/lib/local-3d/`; tests `comfy-trellis-workflow.test.ts`, `comfy-trellis-output.test.ts`.

**Produces:** `applyTrellisWorkflow(inputs:{image,seed,node})`; `comfyTrellisConfig(env?):{url,node,input,outputExt}`; `readTrellisOutput(baseUrl,promptId,ext,fetch?):Promise<ref|null>`.

- [ ] Step 1: failing tests — sentinels all replaced; config reads env + defaults `.glb`; reader returns `null` for queued/empty history, the ref once a `.glb` output is present (stub fetch).
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement; JSON a documented TRELLIS.2 image→3D starting graph.
- [ ] Step 4: run → PASS.
- [ ] Step 5: commit — `feat(web): add a ComfyUI TRELLIS.2 workflow and output reader for local 3D`.

---

### Task 2: ComfyUI TRELLIS engine

**Files:** Create `comfy-trellis-engine.ts`; test `comfy-trellis-engine.test.ts`.

**Produces:** `createComfyTrellisEngine(deps):Local3dEngine` + `realComfyTrellisEngine()` (env per call, mirrors `realModlyEngine`).
- status(): `systemStats` unreachable → `offline`; node absent → `no-model`; else `usable`.
- generate(): upload → queue → poll `readTrellisOutput` → on abort `interrupt()` + `Model3dError('timeout')`; `view` → write output; empty → `Model3dError('bad-answer')`; `ComfyError('unreachable')` → `Model3dError('local-missing')`.

- [ ] Step 1: failing tests — stub client: `offline`/`no-model`/`usable`; happy path writes GLB; abort before `.glb` → `timeout` + `interrupt` called; empty GLB → `bad-answer`.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: run → PASS.
- [ ] Step 5: commit — `feat(web): run local 3D through TRELLIS.2 in the user's ComfyUI`.

---

### Task 3: Engine selection by env

**Files:** Modify `select-engine.ts`; test `select-engine.test.ts`.

**Produces:** `realLocal3dEngine()` picks by `STILINDEX_LOCAL_3D_ENGINE`: `comfy` → ComfyUI TRELLIS engine; else (default) → Modly. Keep lazy-import + globalThis caching.

- [ ] Step 1: failing test — env `comfy` routes to the comfy engine; default routes to Modly (assert the selector's branch).
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: run → PASS.
- [ ] Step 5: commit — `feat(web): choose the local 3D engine with STILINDEX_LOCAL_3D_ENGINE`.

---

### Task 4: Docs

**Files:** Modify `docs/configuration.md`, `docs/tryon-status.md`, `README.md` (if it lists local 3D engines).

- [ ] Step 1: write the env vars + ComfyUI TRELLIS.2 setup (node pack, weights incl. gated DINOv3 via ComfyUI, ~minutes/run, workflow JSON is a starting point).
- [ ] Step 2: full `pnpm --filter web test` → PASS.
- [ ] Step 3: commit — `docs: document TRELLIS.2 as a local 3D engine via ComfyUI`.

---

## Notes

- Mirror `modly-engine.ts` (engine shape), 2D `comfy-engine.ts`/`comfy-client.ts` (ComfyUI calls), `comfy-workflow.ts` (template).
- No real ComfyUI in CI — stub the client.
- Do not touch `engine.ts`, `runs.ts`, `status.ts` types, or the routes.
