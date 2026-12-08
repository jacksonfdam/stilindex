# Local Try-on Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dress a look on the user's own machine with FLUX.2 [klein] 4B through stable-diffusion.cpp, installed by `./run.sh` on a yes, with fal.ai kept as the hosted fallback.

**Architecture:** A pinned manifest describes the `sd-cli` build and model files. An installer (run from `run.sh`) checks the machine, asks, downloads, verifies SHA-256 and writes `installed.json`. The web server runs `sd-cli` as a cancellable job behind `/api/tryon/local/*`, fetching product pictures itself by product id. The studio gets a second `TryOnProvider` and offers the local model first when the server says it is usable.

**Tech Stack:** Next.js 16 route handlers, TypeScript, vitest, `sharp` (grid image), Node built-ins (`node:https`, `node:dns`, `node:net`, `node:crypto`, `node:child_process`), stable-diffusion.cpp `sd-cli`, Bash 3.2 (`run.sh`).

**Spec:** `docs/superpowers/specs/2026-12-08-local-tryon-design.md`

## Global Constraints

- Model: FLUX.2 [klein] 4B only. Diffusion `flux-2-klein-4b-Q8_0.gguf` (4 300 629 440 bytes) on Macs with 24 GB or more and on Linux; `flux-2-klein-4b-Q4_0.gguf` (2 460 378 560 bytes) on Macs with 16 to 23 GB.
- Pinned sources (copy into the manifest exactly):
  - `leejet/FLUX.2-klein-4B-GGUF` at commit `3b1f5a9dc3abb32238b053aeb3d823c30afdacbd`: Q8_0 sha256 `0bba6951258ec8f92d51114a8fa13e66828297bfff58a738f52729b3ef66fa28`, Q4_0 sha256 `d1023499ef3f2f82ff7c50e6778495195c1b6cc34835741778868428111f9ff4`.
  - `unsloth/Qwen3-4B-GGUF` at `22c9fc8a8c7700b76a1789366280a6a5a1ad1120`: `Qwen3-4B-Q4_K_M.gguf`, 2 497 281 312 bytes, sha256 `f6f851777709861056efcdad3af01da38b31223a3ba26e61a4f8bf3a2195813a`.
  - `Comfy-Org/flux2-klein-4B` at `5b3abca5c0dc1ecd4eaf3340868d09063fc1c965`: `split_files/vae/flux2-vae.safetensors`, 336 211 292 bytes, sha256 `868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3`.
  - stable-diffusion.cpp release `master-1204-682da3a`: `sd-master-682da3a-bin-Darwin-macOS-26.7.2-arm64.zip`, 48 041 162 bytes, sha256 `a027e005cf2991ebe67d9f801cc07b30c078a5340b572b88ad7c19d1fae586da`; `sd-master-682da3a-bin-Linux-Ubuntu-26.04-x86_64-vulkan.zip`, 50 894 652 bytes, sha256 `df4a88cf81f4c749ec50f67e4d5ba4ded4a66d25793d231236b3375e0fc44a07`.
  - Hugging Face URLs take the form `https://huggingface.co/<repo>/resolve/<commit>/<path>`.
- Qualification: macOS arm64 with ≥ 16 GB; Linux x86_64 with a Vulkan GPU ≥ 8 GB device-local memory. Everything else is never offered. 16–23 GB Macs and Linux are "marked untested" in every message that offers them.
- `sd-cli` fixed options: `--cfg-scale 1.0 --steps 4 --sampling-method euler --offload-to-cpu`. Output long side 1024, aspect of the person photo. Random seed, recorded.
- At most 4 references: person first; up to 3 pieces one each; 4 or more pieces become one grid image as reference 2.
- One local run at a time. Timeout 15 minutes, `STILINDEX_LOCAL_TRYON_TIMEOUT_MS` overrides. Keep the latest 10 finished images.
- Files live under `<STILINDEX_DATA_DIR>/local-tryon/`. `installed.json` is written last.
- `STILINDEX_LOCAL_TRYON=1` answers yes, `0` no; no terminal and no variable means do nothing. A no writes `local-tryon/declined`, which stops only the first offer.
- A local failure never falls back to fal.ai. No URL from a request is fetched by the server.
- Product picture fetch: https only at every hop, ≤ 3 redirects, public addresses only (checked at connect time), image type by first bytes, ≤ 15 MB, 30 s timeout, no browser disguise.
- New error codes: `local-missing`, `local-memory`, `busy`.
- Install or status failures never stop `run.sh` or the app.
- Commit messages: Conventional Commits in English, no assistant attribution, explicit file lists per commit.

## Review Focus

1. **A Mac older than the pinned build's minimum macOS** (the asset name says it was built on macOS 26.7.2): the installer must refuse with "needs macOS X or later", not download 7 GB and then report a broken install. Test in Task 2.
2. **Not enough free disk space** for the download: refuse before asking, naming how much is needed and free. Test in Task 4.
3. **Ctrl+C or a dropped connection mid-download**: the next `./run.sh` resumes the `.part` file and the app never treats a half install as installed. Tests in Tasks 3 and 4.
4. **The tab is closed mid-run**: `sd-cli` keeps the GPU busy and every new run gets `409`. A run nobody has polled for 60 s is stopped. Test in Task 8.
5. **The server stops mid-run** (Ctrl+C on `run.sh`): the person photo must not stay on disk. Input files of unfinished runs are deleted when the run manager starts. Test in Task 8.

---

## File Structure

```
apps/web/lib/local-tryon/
  manifest.json        pinned files per platform (data)
  manifest.ts          schema, loading, file selection
  paths.ts             every path under data/local-tryon
  hardware.ts          machine facts and qualification
  download.ts          resumable, verified download
  install.ts           the installer's decisions and steps (testable core)
  status.ts            is local try-on usable, and why not
  fetch-image.ts       safe server-side fetch of a product picture
  references.ts        reference images (grid) and the local prompt
  sd-cli.ts            sd-cli arguments and failure classification
  runs.ts              the run manager (one job at a time)
apps/web/scripts/local-tryon-install.ts   CLI wrapper around install.ts
apps/web/app/api/tryon/local/status/route.ts
apps/web/app/api/tryon/local/runs/route.ts
apps/web/app/api/tryon/local/runs/[id]/route.ts
apps/web/app/api/tryon/local/runs/[id]/image/route.ts
apps/web/lib/tryon/local-provider.ts      browser side of a local run
apps/web/lib/tryon/studio-rules.ts        what each step needs per model
```

Modified: `packages/parsers/src/exec.ts`, `apps/web/lib/tryon/{provider,endpoints,eligibility,fal-provider,browser-client}.ts`, `apps/web/components/tryon/{Studio,ConsentNotice}.tsx`, `apps/web/scripts/verify-tryon.ts`, `run.sh`, `scripts/run.test.ts`, root `package.json`, `apps/web/package.json`, `.gitignore` (add `data/local-tryon/`; today only the database, `owned/` and stamps are ignored), README, `docs/configuration.md`, `docs/tryon-status.md`.

Each `.test.ts` sits next to its module, as in the rest of `apps/web/lib`.

---

### Task 1: Manifest and paths

**Files:**
- Create: `apps/web/lib/local-tryon/manifest.json`, `manifest.ts`, `paths.ts`
- Modify: `.gitignore` (add `data/local-tryon/`, so 7 GB of models can never be committed)
- Test: `apps/web/lib/local-tryon/manifest.test.ts`

**Interfaces:**
- Produces:
  - `type PlatformId = 'darwin-arm64' | 'linux-x64-vulkan'`
  - `type ModelSize = 'q8' | 'q4'`
  - `interface ManifestFile { id: string; url: string; bytes: number; sha256: string; path: string }` (`path` relative to `local-tryon/`)
  - `interface Manifest { version: number; sdCli: Record<PlatformId, ManifestFile & { binaryInArchive: string; minMacOS?: string }>; diffusion: Record<ModelSize, ManifestFile>; textEncoder: ManifestFile; vae: ManifestFile }`
  - `loadManifest(): Manifest` (validated with zod, throws on a bad file)
  - `filesFor(manifest: Manifest, platform: PlatformId, size: ModelSize): ManifestFile[]` (binary archive first, then diffusion, text encoder, VAE)
  - `localTryOnPaths(dataDir = resolveDataDir())` returning `{ root, bin, sdCli, models, runs, installed, declined }`, all absolute; `sdCli` is `bin/sd-cli`

- [ ] **Step 1: Find the binary's path in each archive and the macOS minimum.** Download both pinned zips to a scratch folder, check their sha256 against Global Constraints, `unzip -l` each, and record the path of `sd-cli`. For macOS run `vtool -show-build <sd-cli>` (or `otool -l <sd-cli> | grep -A3 LC_BUILD_VERSION`) and record `minos`. Run `<sd-cli> --help` on this Mac and save it as `apps/web/lib/local-tryon/fixtures/sd-cli-help.txt` for Task 7.
- [ ] **Step 2: Write the failing tests** in `manifest.test.ts`:
  - `loads the committed manifest`: `loadManifest().version === 1`.
  - `pins every download`: for every file, `url` starts with `https://`, matches `/resolve/[0-9a-f]{40}/` or `/releases/download/master-1204-682da3a/`, `sha256` matches `/^[0-9a-f]{64}$/`, `bytes > 0`.
  - `uses the pinned checksums`: Q8 and Q4 sha256 and bytes equal the Global Constraints values.
  - `selects the files for a 16 GB Mac`: `filesFor(m, 'darwin-arm64', 'q4').map(f => f.id)` equals `['sd-cli-darwin-arm64', 'diffusion-q4', 'text-encoder', 'vae']`.
  - `keeps every path inside local-tryon`: no `path` contains `..` or starts with `/`.
  - `localTryOnPaths` with `/tmp/x` gives `/tmp/x/local-tryon/bin/sd-cli` and `/tmp/x/local-tryon/installed.json`.
- [ ] **Step 3: Run** `pnpm vitest run apps/web/lib/local-tryon/manifest.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 4: Write `manifest.json` and implement `manifest.ts` and `paths.ts`.** Model files go to `models/<file name>`, archives to `downloads/<asset name>`.
- [ ] **Step 5: Run the test again.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(web): pin the local try-on model and sd-cli files` with the files above, `.gitignore` included.

### Task 2: Machine qualification

**Files:**
- Create: `apps/web/lib/local-tryon/hardware.ts`
- Test: `apps/web/lib/local-tryon/hardware.test.ts`, fixture `apps/web/lib/local-tryon/fixtures/vulkaninfo.txt` (hand-written from vulkaninfo's documented text format, two devices: an 8 GiB discrete GPU and a 2 GiB integrated one)

**Interfaces:**
- Consumes: `Manifest` (Task 1) for `minMacOS`.
- Produces:
  - `interface MachineFacts { platform: NodeJS.Platform; arch: string; memoryBytes: number; macOSVersion: string | null; gpuMemoryBytes: number | null }`
  - `type Qualification = { ok: true; platform: PlatformId; size: ModelSize; untested: boolean } | { ok: false; reason: string }`
  - `qualify(facts: MachineFacts, manifest: Manifest): Qualification`
  - `largestDeviceLocalHeap(vulkaninfoText: string): number | null`
  - `readMachineFacts(exec: Exec): Promise<MachineFacts>` (`sw_vers -productVersion` on macOS, `vulkaninfo` on Linux; a missing program gives `null`, never a throw)

- [ ] **Step 1: Write the failing tests:**
  - 36 GB darwin arm64, macOS ≥ min → `{ ok: true, platform: 'darwin-arm64', size: 'q8', untested: false }`.
  - 24 GB → `q8`, `untested: false`. 16 GB → `q4`, `untested: true`. 8 GB → `ok: false`, reason contains `16 GB`.
  - darwin x64 → `ok: false`, reason contains `Apple Silicon`.
  - macOS below `minMacOS` → `ok: false`, reason contains `macOS <minMacOS> or later` (Review Focus 1).
  - linux x64 with `gpuMemoryBytes` 8 GiB → `{ ok: true, platform: 'linux-x64-vulkan', size: 'q8', untested: true }`; with 4 GiB → `ok: false`; with `null` → `ok: false`, reason contains `Vulkan`.
  - win32 → `ok: false`, reason contains `WSL`.
  - `largestDeviceLocalHeap(fixture)` → `8 * 1024 ** 3`; on `''` → `null`.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/lib/local-tryon/hardware.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Memory threshold uses `os.totalmem()` rounded to whole GiB, so a "16 GB" Mac reporting 17 179 869 184 bytes counts as 16. Version compare numerically by dotted parts.
- [ ] **Step 4: Run the test again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): decide which machines can run local try-on`.

### Task 3: Verified, resumable download

**Files:**
- Create: `apps/web/lib/local-tryon/download.ts`
- Test: `apps/web/lib/local-tryon/download.test.ts` (a `node:http` server on 127.0.0.1 that supports `Range`)

**Interfaces:**
- Consumes: `ManifestFile`.
- Produces: `downloadVerified(file: ManifestFile, root: string, deps?: { fetch?: typeof fetch; onProgress?: (done: number, total: number) => void }): Promise<void>`. Writes `<root>/<file.path>.part`, resumes with `Range: bytes=<size>-` when a `.part` exists, checks size then sha256, renames to `<root>/<file.path>`. Throws `DownloadError` (`code: 'network' | 'size' | 'checksum'`). A file already at the final path with the right size and hash is left alone.

- [ ] **Step 1: Write the failing tests:**
  - `downloads and verifies`: final file exists, `.part` gone.
  - `resumes a partial file`: pre-write the first half to `.part`; the server sees `Range: bytes=<half>-` and the final hash matches (Review Focus 3).
  - `starts over when the server ignores Range` (answers 200 to a range request).
  - `deletes a file with the wrong checksum`: throws `checksum`, neither `.part` nor final file exists.
  - `refuses a larger body than the manifest says`: throws `size`.
  - `skips a file that is already verified`: server receives no request.
- [ ] **Step 2: Run** `pnpm vitest run apps/web/lib/local-tryon/download.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** with `fetch` streaming into `fs.createWriteStream(..., { flags: 'a' })` and a `createHash('sha256')` over the whole file after writing (re-reading the resumed part).
- [ ] **Step 4: Run the test again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): download local try-on files with resume and checksum`.

### Task 4: Installer and `run.sh`

**Files:**
- Create: `apps/web/lib/local-tryon/install.ts`, `apps/web/scripts/local-tryon-install.ts`
- Modify: root `package.json` (script `"local-tryon": "tsx apps/web/scripts/local-tryon-install.ts"`), `run.sh` (new `install_local_tryon` after `install_chrome`), `scripts/run.test.ts`
- Test: `apps/web/lib/local-tryon/install.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `interface InstalledRecord { manifestVersion: number; platform: PlatformId; size: ModelSize; files: { id: string; path: string; bytes: number; sha256: string }[]; installedAt: string }`
  - `readInstalled(paths): InstalledRecord | null` (invalid JSON → `null`)
  - `type InstallDecision = { action: 'skip'; message: string } | { action: 'ask' | 'install'; plan: { files: ManifestFile[]; bytes: number; update: boolean }; untested: boolean }`
  - `decideInstall(input: { qualification: Qualification; installed: InstalledRecord | null; declined: boolean; answer: '1' | '0' | undefined; interactive: boolean; freeBytes: number; manifest: Manifest }): InstallDecision`
  - `runInstall(plan, deps: { download, unzip: (archive: string, dest: string) => Promise<void>, exec: Exec, paths, now }): Promise<InstalledRecord>`

- [ ] **Step 1: Write the failing tests** for `decideInstall`:
  - not qualified → `skip` with the qualification reason.
  - qualified, nothing installed, `answer: undefined`, `interactive: true` → `ask`, `plan.bytes` = sum of the four files, `update: false`.
  - same with `declined: true` → `skip`, message contains `STILINDEX_LOCAL_TRYON=1`.
  - `answer: '1'` and `declined: true` → `install`. `answer: '0'` → `skip`.
  - not interactive, no answer → `skip` with an empty message.
  - installed with current manifest version → `skip`, empty message.
  - installed with an older version and `declined: true` → `ask` with `update: true` (declined only stops the first offer).
  - `freeBytes` below `plan.bytes + 1 GiB` → `skip`, message names both sizes in GB (Review Focus 2).
- [ ] **Step 2: Write the failing tests** for `runInstall` with fakes:
  - downloads each file, unzips the archive into `bin/`, copies `binaryInArchive` to `bin/sd-cli` with mode 0755, runs `sd-cli --version`, then writes `installed.json`; `installed.json` is written last (record the order of fake calls).
  - when a download throws, `installed.json` is not written and an existing older `installed.json` is left as it was (Review Focus 3).
  - when `sd-cli --version` exits non-zero, throws and writes nothing.
  - on an update, model files no longer in the new record are deleted after the new ones verify.
- [ ] **Step 3: Run** `pnpm vitest run apps/web/lib/local-tryon/install.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement `install.ts`.** `unzip` uses the system `unzip` through `exec` (argument array); when it is missing, throw "Install unzip and run ./run.sh again".
- [ ] **Step 5: Implement the CLI** `local-tryon-install.ts`. It reads facts, free space (`fs.statfs` on the data dir), the env answer and `process.stdin.isTTY`; prints the plan as lines of `<file>  <size in GB>` and a total, plus "Not yet tested on this kind of machine" when `untested`; asks `Install local try-on (about N GB)? [y/N] `; on no writes `declined`; on install shows progress every 5 %; always exits 0, printing failures as one warning line.
- [ ] **Step 6: Run the test again.** Expected: PASS.
- [ ] **Step 7: Add `install_local_tryon` to `run.sh`:** runs `pnpm local-tryon` with stdin from the terminal; `|| warn "Local try-on could not be installed. STILINDEX will still start; try-on can use a fal.ai key."`. Add to `scripts/run.test.ts`: the step is called after `install_chrome`, and a failing `pnpm local-tryon` stub does not stop the start.
- [ ] **Step 7b: Run** `pnpm vitest run scripts/run.test.ts`. Expected: PASS.
- [ ] **Step 8: Commit** `feat: offer to install local try-on from run.sh`.

### Task 5: Status and its route

**Files:**
- Create: `apps/web/lib/local-tryon/status.ts`, `apps/web/app/api/tryon/local/status/route.ts`
- Test: `apps/web/lib/local-tryon/status.test.ts`, `apps/web/app/api/tryon/local/status/status.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 2, 4.
- Produces:
  - `type LocalStatus = { usable: true; untested: boolean; version: string } | { usable: false; code: 'unsupported' | 'not-installed' | 'outdated' | 'broken'; message: string }`
  - `localTryOnStatus(deps: { exec: Exec; paths; manifest; facts: () => Promise<MachineFacts> }): Promise<LocalStatus>`, cached per process; `resetStatusCache()` for tests and after an install.
  - `GET /api/tryon/local/status` → `200` with `LocalStatus`.

- [ ] **Step 1: Write the failing tests** (temp data dir, fake exec):
  - not qualified → `unsupported` with the qualification reason.
  - no `installed.json` → `not-installed`, message contains `STILINDEX_LOCAL_TRYON=1 ./run.sh` and the download size in GB.
  - `installed.json` with `manifestVersion` 0 → `outdated`, message `Run ./run.sh to update local try-on.`
  - a recorded file missing or a different size → `broken`, message contains `STILINDEX_LOCAL_TRYON=1 ./run.sh`.
  - `sd-cli --version` fails → `broken`.
  - all good → `usable: true`, `version` from the `--version` output, `untested` from the qualification.
  - the route answers JSON with status 200 in every case.
- [ ] **Step 2: Run** the two test files. Expected: FAIL.
- [ ] **Step 3: Implement.** Size check uses `statSync`, never a full hash (too slow per request).
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): report whether local try-on is usable`.

### Task 6: Safe product picture fetch

**Files:**
- Create: `apps/web/lib/local-tryon/fetch-image.ts`
- Test: `apps/web/lib/local-tryon/fetch-image.test.ts`

**Interfaces:**
- Produces:
  - `isPublicAddress(address: string): boolean` (IPv4 and IPv6, including IPv4-mapped IPv6)
  - `fetchStoreImage(url: string, deps?: { request?: typeof https.request; lookup?: typeof dns.lookup; timeoutMs?: number; maxBytes?: number }): Promise<{ bytes: Uint8Array; type: OwnedImageType }>`; throws `ImageFetchError` (`code: 'not-https' | 'private-address' | 'too-many-redirects' | 'too-large' | 'not-image' | 'http' | 'timeout'`).
  - Reuses `sniffImageType` and `OwnedImageType` from `apps/web/lib/server/owned-files.ts`.

- [ ] **Step 1: Write the failing tests:**
  - `isPublicAddress`: false for `127.0.0.1`, `10.1.2.3`, `172.16.0.1`, `192.168.1.1`, `169.254.169.254`, `100.64.0.1`, `0.0.0.0`, `224.0.0.1`, `::1`, `fc00::1`, `fe80::1`, `::ffff:127.0.0.1`; true for `151.101.1.1` and `2a04:4e42::1`.
  - an `http://` URL → `not-https` with no request made.
  - a host resolving to `127.0.0.1` (fake `lookup`) → `private-address`, and the check runs inside the connection's `lookup` option so a second resolution cannot differ (assert the fake `request` received a `lookup` function).
  - a redirect to `http://` → `not-https`; four redirects → `too-many-redirects`.
  - a 16 MB body → `too-large` (stops reading); a text body with `content-type: image/jpeg` → `not-image`.
  - a 403 → `http` with status in the message.
  - no `user-agent` header other than `STILINDEX` is sent (no browser disguise).
- [ ] **Step 2: Run** `pnpm vitest run apps/web/lib/local-tryon/fetch-image.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** with `node:https.request(url, { lookup, timeout })`, manual redirects, and a `node:net` `BlockList` for the ranges in the test. Defaults: 15 MB, 30 000 ms.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): fetch product pictures safely for local try-on`.

### Task 7: References, prompt and `sd-cli` arguments

**Files:**
- Create: `apps/web/lib/local-tryon/references.ts`, `apps/web/lib/local-tryon/sd-cli.ts`
- Modify: `apps/web/package.json` (add `sharp` as a direct dependency at the version already in the lockfile, `0.35.6`), `packages/parsers/src/exec.ts` (add `signal?: AbortSignal` to `ExecOptions`, passed to `execFile`; an aborted run rejects with `RunnerError('cancelled', …)`, and add `'cancelled'` to the `RunnerError` codes)
- Test: `references.test.ts`, `sd-cli.test.ts`, extend `packages/parsers/src/exec.test.ts`

**Interfaces:**
- Consumes: `orderPieces`, `SLOT_WORDS` (export it from `apps/web/lib/tryon/prompt.ts`), `Category`.
- Produces:
  - `interface RefPiece { category: Category; bytes: Uint8Array }`
  - `buildReferences(person: Uint8Array, pieces: RefPiece[], dir: string): Promise<{ files: string[]; layout: 'separate' | 'grid'; order: Category[] }>` (writes PNGs into `dir`; person first)
  - `buildLocalPrompt(order: Category[], layout: 'separate' | 'grid'): string`
  - `outputSize(width: number, height: number): { width: number; height: number }` (long side 1024, both multiples of 64)
  - `sdArgs(input: { files: { diffusion: string; textEncoder: string; vae: string }; references: string[]; prompt: string; size: { width: number; height: number }; seed: number; output: string }): string[]`
  - `classifySdFailure(stderr: string, exitCode: number): { code: 'local-memory' | 'local-missing' | 'bad-answer'; message: string }`

- [ ] **Step 1: Write the failing tests:**
  - `buildReferences` with 3 pieces → 4 files, `layout: 'separate'`. With 4 and with 13 pieces → 2 files, `layout: 'grid'`; the grid's cells follow dressing order (check `order`) and the grid image is at most 2048 px on its long side (read back with `sharp().metadata()`).
  - `buildLocalPrompt(['top','bottom'], 'separate')` contains `Image 2 is the top.` and `Image 3 is the trousers.`; the grid prompt contains `Image 2 shows the pieces in a grid, left to right, top to bottom: the top, the trousers, the shoes, the accessory.`; both contain `Keep the face, body shape, skin tone, hair and pose`.
  - `outputSize(1536, 2048)` → `{ width: 768, height: 1024 }`; `outputSize(3000, 1000)` → width 1024, height a multiple of 64.
  - `sdArgs` contains, in order of pairs: `--diffusion-model`, `--vae`, `--llm`, one `-r` per reference, `-p`, `--cfg-scale 1.0`, `--steps 4`, `--sampling-method euler`, `--offload-to-cpu`, `-W`, `-H`, the seed flag and the output flag. Every flag name must appear in `fixtures/sd-cli-help.txt` from Task 1 (assert it, so a renamed option fails the test).
  - `classifySdFailure` maps `out of memory`, `failed to allocate`, `MTLBuffer` and `ErrorOutOfDeviceMemory` stderr to `local-memory`; `No such file` / `failed to load model` to `local-missing`; anything else to `bad-answer`.
  - `exec` with an aborted signal rejects with code `cancelled` (use `sleep 5`).
- [ ] **Step 2: Run** the three test files. Expected: FAIL.
- [ ] **Step 3: Implement.** Grid: 3 columns for 5 or more pieces, otherwise 2; cells 512×512 with the piece fitted (`fit: 'contain'`), white background, PNG.
- [ ] **Step 4: Run again, plus `pnpm vitest run packages/parsers` for the exec change.** Expected: PASS.
- [ ] **Step 5: Commit** in two: `feat(parsers): let a running program be stopped` (exec only), then `feat(web): build local try-on references and sd-cli arguments`.

### Task 8: Run manager and routes

**Files:**
- Create: `apps/web/lib/local-tryon/runs.ts`, `apps/web/app/api/tryon/local/runs/route.ts`, `.../runs/[id]/route.ts`, `.../runs/[id]/image/route.ts`
- Test: `apps/web/lib/local-tryon/runs.test.ts`, `apps/web/app/api/tryon/local/runs/runs.test.ts`

**Interfaces:**
- Consumes: Tasks 5–7, `getProducts`, `getOwned`, `readOwnedImage`, `sniffImageType`, `getContext`.
- Produces:
  - `type RunState = { id: string; status: 'running'; note: string } | { id: string; status: 'done'; seed: number } | { id: string; status: 'failed'; code: TryOnErrorCode; message: string; pieceTitle?: string }`
  - `createRunManager(deps: { exec: Exec; fetchImage; paths; status: () => Promise<LocalStatus>; now: () => number; timeoutMs: number; abandonAfterMs: number }): { start(input: { photo: Uint8Array; pieces: { category: Category; title: string; load: () => Promise<Uint8Array> }[] }): RunState | { busy: string }; get(id: string): RunState | null; cancel(id: string): boolean; imagePath(id: string): string | null }`
  - `runManager()` singleton on `globalThis`, as `context.ts` does; on creation it deletes every file except `out.png` inside `runs/*` (Review Focus 5).
  - `POST /api/tryon/local/runs` (multipart: `photo` file ≤ 25 MB, checked by first bytes; `pieces` JSON `[{ kind: 'product' | 'owned', id }]`, 1 to 13, ids matching the product/owned id patterns) → `202 { id }`; `409 { error: { code: 'busy', message: 'Another try-on is running on this computer.' } }`; `503` with the status message when not usable; `400`/`404` for bad input or unknown ids.
  - `GET /api/tryon/local/runs/[id]` → `RunState` (each GET counts as a poll); `DELETE` → `204`; `GET .../image` → the PNG with `cache-control: private, no-store`.

- [ ] **Step 1: Write the failing manager tests** (fake exec that writes `out.png`, fake fetch, fake clock):
  - start → `running`; after exec resolves → `done`; the person photo and references are gone, `out.png` stays.
  - a second start while running → `{ busy: <first id> }`.
  - cancel → exec's signal is aborted → `failed`, code `timeout`, message `The run was stopped.`, inputs deleted.
  - exec running past `timeoutMs` → `failed`, code `timeout`.
  - no `get` for `abandonAfterMs` (60 000) → the run is cancelled (Review Focus 4).
  - a piece whose `load` throws `ImageFetchError` → `failed`, code `unreachable-image`, `pieceTitle` set, message `The store did not let this computer download the picture of <title>.`
  - stderr with `out of memory` → `failed`, code `local-memory`.
  - an eleventh finished run deletes the oldest run folder.
  - a manager created over a `runs/` folder holding `person.jpg` from a killed run deletes it.
- [ ] **Step 2: Write the failing route tests** (temp data dir, a crawled product inserted with `upsertProducts`):
  - the product's `imageUrl` is fetched, never a URL from the form (send an extra `url` field and assert the fake fetch never sees it).
  - sample products (`source: 'sample'`) → `400`, same text as `REFUSAL_TEXT.sample`.
  - a photo that is not an image → `400`; 14 pieces → `400`; unknown id → `404`.
  - not usable → `503` with the status message.
  - second POST → `409` `busy`.
  - DELETE then GET → `failed`.
- [ ] **Step 3: Run** both files. Expected: FAIL.
- [ ] **Step 4: Implement.** Paths come from `localTryOnPaths`; run ids are `randomUUID()`; route params are validated as UUIDs before touching the disk.
- [ ] **Step 5: Run again.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(web): run local try-on as a job on this computer`.

### Task 9: Browser side: providers and rules

**Files:**
- Create: `apps/web/lib/tryon/local-provider.ts`, `apps/web/lib/tryon/studio-rules.ts`
- Modify: `provider.ts` (codes `local-missing`, `local-memory`, `busy`; `toModel(input: { image: ImageRef; signal?: AbortSignal })`), `fal-provider.ts` (`toModel` resolves the `ImageRef` with its existing `resolve`, so a blob is uploaded first), `endpoints.ts` (`LOCAL_LOOK_ENDPOINT = 'local:flux2-klein-4b'`, **not** in `ALLOWED_ENDPOINTS`), `eligibility.ts` (product pieces carry `id`), `browser-client.ts` (`browserLocalProvider()`), `apps/web/scripts/verify-tryon.ts` (new `toModel` shape)
- Test: `local-provider.test.ts`, `studio-rules.test.ts`, extend `fal-provider.test.ts`, `eligibility.test.ts`, `endpoints` assertion

**Interfaces:**
- Consumes: Task 8's routes and `RunState`.
- Produces:
  - `createLocalProvider(deps: { fetch: typeof fetch; pollMs?: number; sleep?: (ms: number) => Promise<void> }): TryOnProvider & { dressFromPlan(input: { person: Blob; pieces: PlannedPiece[]; signal?: AbortSignal; onNote?: (note: string) => void }): Promise<{ imageUrl: string }> }`. `imageUrl` is `/api/tryon/local/runs/<id>/image`. `toModel` throws (the studio never calls it). `estimateCostUSD` → 0.
  - `PlannedPiece.image` product variant becomes `{ kind: 'product'; id: string; url: string }`.
  - `stepRules(input: { endpoint: string; local: LocalStatus | null; hasKey: boolean; agreed: boolean; hasPhoto: boolean; busy: boolean }): { isLocal: boolean; needsKey: boolean; canDress: boolean; missing: string; costLabel: string }` (`costLabel` is `Free` for local, `$0.03` style for fal).

- [ ] **Step 1: Write the failing tests:**
  - `ALLOWED_ENDPOINTS` does not contain `LOCAL_LOOK_ENDPOINT`.
  - `tryOnPlan` product pieces include the product id.
  - local provider: POSTs `photo` and `pieces` (ids only, no URLs), polls until `done`, returns the image URL; maps a `failed` state to `TryOnError` with the same code, message and `pieceTitle`; on abort sends `DELETE` and rejects with `timeout` code and message `The run was stopped.`; maps `409` to code `busy`, `503` to `local-missing` with the server's message.
  - fal `toModel({ image: { kind: 'blob', … } })` uploads first and sends the uploaded URL as `image_url`.
  - `stepRules`: local usable + no key + photo + agreed → `canDress: true`, `needsKey: false`, `costLabel: 'Free'`; fal endpoint + no key → `canDress: false`, `missing: 'Needs your key.'`; local selected but status not usable → `canDress: false`, `missing` is the status message.
- [ ] **Step 2: Run** the affected test files. Expected: FAIL.
- [ ] **Step 3: Implement.** Poll every 2 000 ms.
- [ ] **Step 4: Run again, plus `pnpm typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): add the local try-on provider to the studio code`.

### Task 10: Studio screen

**Files:**
- Modify: `apps/web/components/tryon/Studio.tsx`, `apps/web/components/tryon/ConsentNotice.tsx`

**Interfaces:**
- Consumes: `stepRules`, `browserLocalProvider`, `browserTryOnProvider`, `LOCAL_LOOK_ENDPOINT`, `GET /api/tryon/local/status`.

- [ ] **Step 1: Load the status once on mount** (`fetch('/api/tryon/local/status')`); a failed fetch counts as not usable with the message `Local try-on status could not be read.` Default `endpoint` is `LOCAL_LOOK_ENDPOINT` when usable, otherwise `DEFAULT_LOOK_ENDPOINT`.
- [ ] **Step 2: Image model step:** when usable, a first radio `On this computer` with `Free, a few minutes` (plus ` · not yet tested on this kind of machine` when `untested`). When not usable and the code is not `unsupported`, one muted line with the status message under the list; when `unsupported`, one line `Local try-on is not available on this computer: <reason>`.
- [ ] **Step 3: Key step:** when local is selected, state `done` and text `Not needed for the model on this computer.`
- [ ] **Step 4: Consent:** `ConsentNotice` takes `mode: 'local' | 'fal'`. Local text: `Your photo stays on this computer. The app downloads the pieces' pictures from the stores to dress it.` plus the existing consent sentence and checkbox; no price.
- [ ] **Step 5: Dress:** local uses `dressFromPlan` with `onNote` feeding the running note (`dressing the photo on this computer; this takes a few minutes`); the button shows `Free`; the stop note reads `Stopping ends the run on this computer.` Errors are shown as today, never retried on fal.ai.
- [ ] **Step 6: 3D step:** when the image came from the local run, fetch it as a blob and call the fal provider's `toModel({ image: { kind: 'blob', blob, name: 'look.png' } })`; the text adds `The generated image, which shows you, is uploaded to fal.ai to build the model.` For fal images pass `{ kind: 'url', url }`.
- [ ] **Step 7: Check in the browser** (dev server via preview tools): with no install, the studio looks as before plus the status line; with `installed.json` faked and `sd-cli` stubbed, the local option is first and selected, the key step says not needed, and Dress posts to `/api/tryon/local/runs`. Check light and dark and 375 px width.
- [ ] **Step 8: Run** `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.
- [ ] **Step 9: Commit** `feat(web): offer local try-on first in the studio`.

### Task 11: Documentation

**Files:**
- Modify: `README.md` (Try-on section: local first, what it downloads, from where, licences, how to remove: delete `data/local-tryon`), `docs/configuration.md` (`STILINDEX_LOCAL_TRYON`, `STILINDEX_LOCAL_TRYON_TIMEOUT_MS`), `docs/tryon-status.md` (a local section: what tests cover; 16–23 GB Macs and Linux Vulkan untested and a request to report time and memory)

- [ ] **Step 1: Write the three changes**, keeping the README's existing voice (short, plain, no marketing).
- [ ] **Step 2: Commit** `docs: describe local try-on`.

### Task 12: Real-machine check (M3 Pro, 36 GB)

- [ ] **Step 1:** Remove `data/local-tryon`, run `STILINDEX_LOCAL_TRYON=1 ./run.sh`, confirm the four files download, verify and `installed.json` appears; interrupt once mid-download and confirm the next run resumes.
- [ ] **Step 2:** Crawl Kappahl, then dress three real looks with 1, 3 and 6 pieces. For each, record run time, peak memory (Activity Monitor or `/usr/bin/time -l` on a direct `sd-cli` run with the same arguments) and whether the face, body and every piece survive.
- [ ] **Step 3:** If the grid at 4+ pieces loses pieces, try separate references at 4 pieces only (the klein limit) and keep whichever works; update the threshold and its test.
- [ ] **Step 4:** Record results in `docs/tryon-status.md`. Commit `docs: record the local try-on check on an M3 Pro`.
