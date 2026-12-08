# STILINDEX — Local try-on design

Date: 2026-12-08
Status: approved 2026-12-08

## 1. Intent

People clone STILINDEX and run it on their own machine. Today the try-on
studio works only with the user's own fal.ai key: the photo goes to fal.ai and
every image costs money. The owner wants try-on to run on the user's own
machine whenever that machine can, and to fall back to a hosted image API key
when it cannot.

Why local is better: the photo never leaves the machine, there is no cost per
image, and no account is needed. That matches why STILINDEX is local-first in
the first place.

The owner chose that **STILINDEX installs the local model itself** (rather
than detecting one the user set up) and that it does so with
**stable-diffusion.cpp**.

## 2. Goals, non-goals, anti-goals

### Goals

- On a machine that can run it, `./run.sh` offers to install local try-on,
  says how much it will download, and installs it only on a yes.
- When local try-on is installed, the studio offers it first and selects it by
  default. Dressing a look needs no key and sends nothing to fal.ai.
- When it is not installed or the machine cannot run it, the studio works
  exactly as today with a fal.ai key, and says in one line why local is not
  offered and how to get it.
- A failed or skipped install never stops the app from starting.

### Non-goals (this version)

- Local 3D. The 3D step stays on fal.ai (Trellis 2) and needs a key.
- Local try-on in Docker. Containers on macOS have no Metal access; the Docker
  image stays fal-only.
- Native Windows. As today, Windows users use WSL or Docker.
- A choice of local models. One model, picked here. Qwen Image Edit 2511 for
  large machines can come later.
- Other hosted image APIs than fal.ai.
- A local model for the browser-use crawl backend. That is a separate change.

### Anti-goals (a failure even if it works)

- Downloading anything without asking, or running anything not checked
  against a pinned SHA-256.
- Sending the photo off the machine when the user chose the local model,
  for any reason, including a silent fallback to fal.ai on error.
- Offering local try-on on a machine where it would crash or take so long the
  user gives up.
- Accepting an image URL from the browser and fetching it from the server
  (that would let any page make this machine fetch any address).

## 3. Constraints and facts this design rests on

Checked on 2026-12-08.

- **Model: FLUX.2 [klein] 4B.** Apache 2.0, ungated on Hugging Face. One
  checkpoint does text-to-image, single-reference and multi-reference editing.
  BFL says multi-reference editing takes up to four reference images.
  The 9B variants and FLUX.2 dev are under a non-commercial licence and are
  gated; FLUX.3 Image Klein (2026-10) is under the FLUX Kommunity licence.
  Neither fits an MIT project that downloads weights for its users.
- **Files** (all Apache 2.0, ungated, pinned by repository commit):
  | Part | Source | Size |
  |---|---|---|
  | Diffusion model | `leejet/FLUX.2-klein-4B-GGUF`, `flux-2-klein-4b-Q8_0.gguf` or `-Q4_0.gguf` (section 5) | 4.30 GB or 2.46 GB |
  | Text encoder | `unsloth/Qwen3-4B-GGUF`, `Qwen3-4B-Q4_K_M.gguf` | about 2.5 GB |
  | VAE | `Comfy-Org/flux2-klein-4B`, `split_files/vae/flux2-vae.safetensors` | about 0.3 GB |
  Hugging Face publishes each LFS file's SHA-256 (its `oid`), which becomes the
  pinned checksum. Total about 5.3 GB with Q4_0, about 7.1 GB with Q8_0.
- **Runtime: stable-diffusion.cpp `sd-cli`.** Supports FLUX.2 klein since
  2026-01-18. Reference images are passed with repeated `-r`. Klein uses
  `--cfg-scale 1.0`, `--steps 4`, `--sampling-method euler`,
  `--offload-to-cpu`. Releases are rolling `master-NNNN-<sha>` builds; GitHub
  publishes a SHA-256 digest for every asset. Builds exist for macOS arm64
  (Metal), Linux x86_64 (CPU, Vulkan, ROCm) and Windows. There is no Linux
  CUDA build; the Vulkan build runs on NVIDIA cards.
- **Option names change.** The project is under active development and has
  removed flags before. The version is pinned and only changed together with
  a re-run of the verification in section 9.
- **The studio today** (`apps/web/components/tryon/Studio.tsx`) runs in the
  browser and calls fal.ai through `/api/fal/proxy`. It sends the person
  photo (re-encoded in the browser) plus up to 13 pieces: product pictures as
  their store URLs, owned items' photos as uploads. `TryOnProvider`
  (`apps/web/lib/tryon/provider.ts`) is the seam. `buildLookPrompt` numbers
  the images: image 1 is the person, then one image per piece.
- **The web app only answers on 127.0.0.1** and refuses cross-site writes
  (`apps/web/lib/server/guard.ts`). New routes go through the same guard.
- **Child processes** are run with an argument array and a minimal
  environment (`packages/parsers/src/exec.ts`).

## 4. Approaches considered

1. **stable-diffusion.cpp, installed by STILINDEX (chosen).** A pinned `sd-cli`
   build and quantised model files, checked by SHA-256, run once per try-on
   from the web server. No Python or PyTorch, the smallest download, and it
   runs on Metal, Vulkan (NVIDIA and AMD) and CPU. Cost: its options change
   between versions, so the version is pinned and re-verified on every bump.
2. **Python diffusers through `uv`.** The reference implementation and the
   first place new models appear, and it mirrors the browser-use worker. But
   PyTorch adds 2 to 3 GB plus full-precision weights, and on Apple Silicon it
   is slower and uses more memory.
3. **ComfyUI** was dropped: a whole server and plugin ecosystem to install
   and keep secure for one feature. **Ollama** image generation was dropped:
   macOS only, experimental and text-to-image only.

The owner also chose between detecting a runtime the user installs and
STILINDEX installing it, and chose installing.

## 5. Install

### Who qualifies

The installer decides from the platform and memory, before asking anything:

| Platform | Qualifies when | `sd-cli` build | Diffusion model |
|---|---|---|---|
| macOS, Apple Silicon, 24 GB or more | always | macOS arm64 | Q8_0 (4.30 GB) |
| macOS, Apple Silicon, 16 to 23 GB | always, marked untested | macOS arm64 | Q4_0 (2.46 GB) |
| Linux x86_64 | `vulkaninfo --summary` lists a GPU with 8 GB or more; marked untested | Vulkan | Q8_0 |
| Anything else | Never offered | — | — |

The owner chose to offer the two untested rows now rather than wait for a
test machine (2026-12-08). The question and the docs say plainly that these
setups have not been tried. Linux is detected through Vulkan, not
`nvidia-smi`, because the build needs a working Vulkan driver; a machine with
an NVIDIA card but no Vulkan driver is told to install one. The manifest lists
both diffusion files; the installer downloads only the one for the machine.

A machine that does not qualify is told why in one line and never asked
again until the hardware changes. CPU-only machines are not offered local
try-on: a run would take far too long.

### Asking

`run.sh` gains a step after the Chrome download: `install_local_tryon`. It
runs `node scripts/local-tryon/install.mjs`, which does the work (Bash 3.2 on
macOS is too limited for downloads with checks).

- On a qualifying machine without local try-on, it prints what it would
  download (sizes, total, where to) and asks `Install local try-on? [y/N]`.
- `STILINDEX_LOCAL_TRYON=1` answers yes, `0` answers no, for scripted runs.
  Without a terminal and without the variable, it does nothing.
- A no is remembered in `data/local-tryon/declined` and not asked again.
  `STILINDEX_LOCAL_TRYON=1 ./run.sh` installs later; deleting the folder
  removes it.

### Downloading

- A manifest committed in the repository,
  `scripts/local-tryon/manifest.json`, lists every file: URL with a pinned
  commit or release tag, size and SHA-256, per platform for the binary.
  Nothing is downloaded that is not in it.
- Files go to `data/local-tryon/` (inside `STILINDEX_DATA_DIR`), each to a
  `.part` file first, resumed if interrupted, then checked against its
  SHA-256 and renamed. A mismatch deletes the file and stops the install with
  a message.
- The `sd-cli` archive is unpacked into `data/local-tryon/bin/`, and
  `sd-cli --version` must run.
- At the end the installer writes `data/local-tryon/installed.json`: the
  manifest version, the files and their checksums. The app trusts only this
  file plus the files being there.
- Any failure prints a warning and returns; the app still starts.
- A later manifest version (after a STILINDEX update) is offered as an update
  the same way; old files that are no longer listed are deleted after the new
  ones verify. The `declined` file only stops the first offer; an existing
  install is always offered its update (design call).
- The code supports only the manifest version it ships with. An install from
  an older manifest is reported by `status` as outdated and unusable, with
  "Run `./run.sh` to update local try-on" (design call). `installed.json`
  records the manifest version for this check.

## 6. Running a local try-on

Local runs happen on the web server, which can start programs; the browser
cannot.

### Routes

All under `/api/tryon/local/`, all behind the existing guard:

- `GET status` — whether local try-on is installed and usable, and why not.
  Checks `installed.json`, that the files exist with the recorded sizes, and
  that `sd-cli --version` runs (cached for the life of the process).
- `POST runs` — starts a run. A multipart body with the person photo (the
  browser-prepared JPEG) and the pieces as references, never as URLs:
  `{ kind: 'product', id }` or `{ kind: 'owned', id }`. Answers `202` with a
  run id, or `409` while another run is going (one at a time: one GPU).
- `GET runs/<id>` — the run's state: `running` with a short note, `done`,
  or `failed` with a code and message.
- `GET runs/<id>/image` — the finished PNG.
- `DELETE runs/<id>` — stops the run: the `sd-cli` process is killed.

A run is a job rather than one long request because it takes minutes, the
Stop button must work, and the studio already polls fal.ai the same way.

### Inputs

- **Person photo:** checked by its first bytes (`sniffImageType`), at most
  25 MB, written to `data/local-tryon/runs/<id>/` and deleted when the run
  ends, whatever the result.
- **Product pictures:** the server looks the product up in the database by id
  and fetches its stored `imageUrl`. No URL from the request is ever fetched.
  The stored URL is crawled data and the schema only requires a string, so the
  fetch is checked like untrusted input (design call):
  - https only, at every redirect, with at most three redirects;
  - the host's addresses are resolved first and loopback, private, link-local
    and other non-public addresses are refused;
  - an image content type, checked again by its first bytes, at most 15 MB,
    30 s timeout;
  - a plain request, as STILINDEX's crawler makes them: no browser disguise.
  A picture that cannot be fetched fails the run and names the piece, as the
  fal.ai path does today ("The store did not let this computer download the
  picture of …"). The user can swap that piece and try again.
- **Owned pieces:** read from the data folder by id, as `/api/owned/<id>/image`
  does.
- **Fitting into the model's reference limit:** klein takes up to four
  references. The person is always reference 1. Up to three pieces are sent
  as one reference each. With four or more pieces, the pieces are laid out
  in one grid image (in dressing order, on a white background, each cell
  labelled by position only) and sent as reference 2. The grid is built with
  `sharp`, added as a direct dependency of `@stilindex/web`.
- The prompt is built from the same slot words as `buildLookPrompt`, so no
  product name or brand reaches the model. A grid needs its own wording
  ("Image 2 shows the pieces, top to bottom: …").

### Running `sd-cli`

- Through the same kind of exec as the crawl runners: argument array, minimal
  environment, only paths inside `data/local-tryon/`.
- Fixed options from section 3, plus the output path, the seed (random,
  recorded in the run) and an output size matching the person photo's aspect
  ratio, long side 1024.
- A run that takes longer than 15 minutes is killed and fails as `timeout`.
- Failures map to the studio's error codes, with two new ones:
  `local-missing` (files gone or `sd-cli` will not start: "Run
  `STILINDEX_LOCAL_TRYON=1 ./run.sh` to repair local try-on") and
  `local-memory` (out-of-memory patterns in stderr: "Close other apps and
  try again"). Timeout, cancelled and no output image (`bad-answer`) use the
  existing codes.
- Finished images stay in `data/local-tryon/runs/<id>/` and only the latest
  ten are kept.

## 7. The studio

- The **Image model** step lists the local model first, when `status` says it
  is usable: "On this computer (free, a few minutes)". It is selected by
  default. The fal.ai endpoints follow, as today.
- When local is not usable, one line under the list says why and what to do,
  from `status`: "Local try-on is not installed. Run
  `STILINDEX_LOCAL_TRYON=1 ./run.sh` to install it (about 7 GB)", or "This
  computer does not have enough memory for local try-on".
- With the local model selected:
  - The **key** step is skipped: it says "Not needed for the local model".
  - The **consent** step says the photo stays on this computer and that the
    app downloads the pieces' pictures from the stores. There is no price.
  - The **Dress** button shows "Free" instead of a price. Stop says the run
    is stopped on this computer.
  - Progress notes come from the run's state; there is no percentage.
- A local failure never falls back to fal.ai. It shows the error and lets the
  user try again or pick a fal.ai model themselves.
- **3D after a local image:** the step stays and still needs a key. Its text
  says the generated image will be uploaded to fal.ai to build the model, and
  that this image shows the user. The image is uploaded to fal storage first,
  then sent to Trellis 2 as today.
- `TryOnProvider` gains a local implementation for `dressFullLook`. `toModel`
  stays with fal. The studio picks the provider from the selected model.

## 8. Settings and documentation

- `STILINDEX_LOCAL_TRYON` (`1`/`0`) — answer the install question.
- `STILINDEX_LOCAL_TRYON_TIMEOUT_MS` — the run timeout, default 15 minutes.
- README (Try-on section), `docs/configuration.md` and
  `docs/tryon-status.md` describe local try-on, what it downloads, from
  where, the licences, how to remove it, and what was verified.

## 9. Verification

- **Unit tests:** hardware decisions per platform; manifest parsing; checksum
  mismatch and resume; the install never fails `run.sh`; the routes' guard,
  one-run-at-a-time and cancel; product images fetched only by id; the grid
  for 1 to 13 pieces; the prompt; `sd-cli` arguments; error mapping, with a
  fake exec.
- **On a real machine** (the owner's M3 Pro, 36 GB): install from scratch,
  then dress real crawled looks with 1, 3 and 6 pieces. Record time per run,
  peak memory, and whether the face, body and every piece survive. This is
  free, so it is done before shipping, unlike the fal.ai check.
- **16 GB Macs (Q4_0) and Linux Vulkan** are not verified unless a machine
  is available. The install question, README and `docs/tryon-status.md` say
  so, and ask anyone who runs them to report time and memory.

## 10. Left to the builder

- Exact `sd-cli` release to pin, and the exact options it needs, checked
  against that release.
- Whether three separate piece references or a grid gives better results at
  three pieces; the threshold may move after the real-machine check.
- The grid layout details and the progress notes' wording.
