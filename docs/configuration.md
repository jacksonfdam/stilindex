# Configuration

Back to the [README](../README.md).

STILINDEX needs no configuration to open. The settings below are optional and
are read by the crawl worker from a file named `.env` in the repository root.
That file is git-ignored: create it yourself and never commit it.

```dotenv
# Pause between two requests to a store, in milliseconds.
# Default 3000. Values below 1000 are raised to 1000.
STILINDEX_CRAWL_DELAY_MS=

# Path of an installed Chrome for agent-browser, to skip "agent-browser install".
# macOS: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
AGENT_BROWSER_EXECUTABLE_PATH=

# Cloudflare Browser Run (optional backend). The token needs "Browser Run - Edit".
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_API_TOKEN=

# A model key for the browser-use backend (optional). Any one of these enables it.
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GOOGLE_API_KEY=
```

Other settings:

| Variable | Default | Purpose |
|---|---|---|
| `STILINDEX_DATA_DIR` | `data/` in the repository | Where the database and owned-item photos are kept |
| `PORT` | `3000` | The port `./run.sh` starts the app on |
| `STILINDEX_SKIP_BROWSER` | unset | `1` makes `./run.sh` skip downloading Chrome for agent-browser |
| `STILINDEX_PORT` | `3000` | The port Docker Compose publishes the app on |
| `OBSCURA_BIN` | `obscura` | Path of the Obscura binary, if it is not on `PATH` |
| `UV_BIN` | `uv` | Path of `uv`, used to run the browser-use script |
| `STILINDEX_LLM_MODEL` | the provider's documented default | Model id for the browser-use backend |
| `STILINDEX_LOCAL_TRYON` | unset | `1` makes `./run.sh` install local try-on without asking, `0` never installs it. Unset, it asks once on a machine that can run it |
| `STILINDEX_LOCAL_TRYON_TIMEOUT_MS` | `900000` (15 minutes) | How long one local try-on run may take before it is stopped |
| `STILINDEX_LOCAL_3D_ENGINE` | `modly` | Which local 3D engine builds the model: `modly`, `hunyuan` (Hunyuan3D-2.1), or `comfy` (TRELLIS.2 in your ComfyUI). See below |
| `STILINDEX_MODLY_DIR` | unset | Path of your installed [Modly](https://github.com/lightningpixel/modly) checkout. Setting it enables the on-this-computer 3D build in step 6 of the studio. Without it, only the fal.ai Trellis path is offered |
| `STILINDEX_MODLY_MODEL` | `auto` | Which Modly image-to-3D model to use. `auto` lets Modly pick an installed one |
| `STILINDEX_MODLY_PYTHON` | `python3` | Python used to run Modly's `agent.py` |
| `STILINDEX_MODLY_URL` | `http://127.0.0.1:8765` | Where Modly's backend is reachable |
| `STILINDEX_MODLY_TIMEOUT_MS` | `900000` (15 minutes) | How long one local 3D build may take before it is stopped (Modly). `STILINDEX_LOCAL_3D_TIMEOUT_MS` overrides it for any engine |
| `STILINDEX_HUNYUAN_DIR` | unset | Path of your Hunyuan3D-2.1 install (Apple-Silicon port). Used when `STILINDEX_LOCAL_3D_ENGINE=hunyuan`; enables the on-this-computer 3D build from that install |
| `STILINDEX_HUNYUAN_PYTHON` | `<dir>/venv/bin/python` | Python used to run the Hunyuan3D build |
| `STILINDEX_HUNYUAN_SEED` | `0` | Seed for the Hunyuan3D shape build, for repeatable output |
| `STILINDEX_COMFY_URL` | `http://127.0.0.1:8188` | Your ComfyUI server's address (shared with the ComfyUI try-on engine) |
| `STILINDEX_COMFY_3D_NODE` | `TrellisImageTo3D` | The ComfyUI image-to-3D node class the 3D workflow uses and checks for |
| `STILINDEX_COMFY_3D_INPUT` | `model` | That node's model input, used to check a model is installed |
| `STILINDEX_COMFY_3D_OUTPUT_EXT` | `.glb` | The extension of the file the workflow exports |
| `STILINDEX_SAVE_PAGES` | unset | `1` makes the worker save every page a crawl reads (see below) |
| `STILINDEX_LOCAL_ENGINE` | `sd-cli` | Which backend dresses a look on this computer: `sd-cli` (the bundled stable-diffusion.cpp build that `./run.sh` installs) or `comfy` (a local ComfyUI server) |
| `STILINDEX_COMFY_URL` | `http://127.0.0.1:8188` | The local ComfyUI server the `comfy` engine calls |
| `STILINDEX_COMFY_MODEL` | `flux-2-klein-4b-Q8_0.gguf` | The diffusion model filename the workflow asks ComfyUI for |
| `STILINDEX_COMFY_VAE` | `flux2-vae.safetensors` | The VAE filename the workflow asks ComfyUI for |
| `STILINDEX_COMFY_CLIP` | `qwen_3_4b.safetensors` | The text-encoder filename the workflow asks ComfyUI for |
| `STILINDEX_LOCAL_TRYON_TIMEOUT_MS` | `900000` | How long one local run may take before it is stopped |
| `STILINDEX_ANALYSIS_MODEL` | `llama3.2-vision` | The local [Ollama](https://ollama.com) vision model used for the onboarding photo style report. `gemma4:12b` is the recommended model (see below) |

## Onboarding photo analysis with Ollama

Onboarding can read a photo of yourself and produce a style report — hair,
grooming, silhouettes, colour palette and accessories — then build the five
occasion profiles (Business/Office, Smart Casual, Date Night, Weekend/Casual,
Formal/Events) from it. The analysis runs entirely on this computer through a
local [Ollama](https://ollama.com) vision model, reachable at its default
`http://127.0.0.1:11434`; **the photo is never uploaded.**

Install Ollama and pull a vision model. The recommended model is
`gemma4:12b` — it is widely available and produces a usable report in local
verification:

```bash
ollama pull gemma4:12b
```

Because the built-in default is `llama3.2-vision`, point
`STILINDEX_ANALYSIS_MODEL` at the model you pulled:

```bash
export STILINDEX_ANALYSIS_MODEL=gemma4:12b
```

Any Ollama vision model works. The report parser tolerates partial model
output — missing sections are filled and malformed entries dropped — so
smaller models still yield a usable report. When Ollama or the model is
missing, onboarding simply falls back to the text style quiz — nothing breaks.

## Local try-on with ComfyUI

With `STILINDEX_LOCAL_ENGINE=comfy` (opt-in; the default is `sd-cli`), the
studio can dress a look on this computer by calling a local **ComfyUI**
server instead of fal.ai. The photo never leaves the machine and there is no
per-image cost.

It needs ComfyUI already running with the FLUX.2 [klein] 4B model and its
GGUF loader/text-encoder nodes installed, reachable at `STILINDEX_COMFY_URL`.
The studio shows whether it is reachable and offers it first when it is. The
LU Labs desktop app's macOS beta does **not** expose a ComfyUI API, so it
cannot be driven this way — run ComfyUI itself (on macOS, Windows or Linux),
or leave `STILINDEX_LOCAL_ENGINE` unset to use the bundled engine instead.

The workflow lives in `apps/web/lib/local-tryon/comfy-workflow.json` as a
template to adapt to your own ComfyUI node and model names.

## The on-this-computer 3D build

Step 6 of the studio ("View in 3D") can build the `.glb` either on your
fal.ai account (Trellis 2, about $0.30) or on this computer, free. The local
backend is chosen with `STILINDEX_LOCAL_3D_ENGINE`: `modly` (the default) or
`hunyuan`. STILINDEX installs or launches neither; you own the install and
point STILINDEX at it. The studio shows the "On this computer" choice only
while the chosen engine can run, and the local build needs no fal.ai key.

### Modly

With `STILINDEX_LOCAL_3D_ENGINE=modly`, STILINDEX drives
[Modly](https://github.com/lightningpixel/modly). You install it yourself, start
its backend, and point STILINDEX at it with `STILINDEX_MODLY_DIR`.

Start Modly's backend from your Modly checkout before using the local option:

```bash
python tools/modly-cli/agent.py dev serve-api --detach
```

The studio offers this choice only while Modly is installed, its backend
answers, and at least one image-to-3D model is available.

### Hunyuan3D-2.1

With `STILINDEX_LOCAL_3D_ENGINE=hunyuan`, STILINDEX drives a local
[Hunyuan3D-2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1) install
(the Apple-Silicon/MPS port) that you set up yourself, pointed at with
`STILINDEX_HUNYUAN_DIR`. It runs the install's own virtualenv python on the
look image and writes a shape-only `.glb` — no server to start, no fal.ai key.
A shape-only install produces a grey, untextured mesh; a build takes a few
minutes. The studio offers this choice only while the install directory and the
shape weights are present.

## Saving pages to study a store's layout

Writing a parser for a store means knowing how its pages are built. With
`STILINDEX_SAVE_PAGES=1` in `.env`, the worker also writes each page it reads
during a crawl to `data/pages/<host>/`. That is the HTML exactly as the crawl
received it, after the backend rendered it. A file `pages.jsonl` in the same
folder records the address, final address, status, backend and time of each
page.

The crawl runs the same way and follows the same rules with or without this
setting. Pages are only saved, never sent anywhere. A deep crawl can write up
to 80 pages, which can take tens of megabytes. `data/pages/` is git-ignored;
delete it once you are done. Restart the worker after you change the setting.
Only pages read as HTML are saved: a structured backend returns data, not a
page.

## Local 3D engines

The "View in 3D" step turns a finished look into a 3D model. It runs in the
cloud by default (fal.ai Trellis 2, paid), and can instead run on your own
computer. Two local engines are available, picked with
`STILINDEX_LOCAL_3D_ENGINE`:

- **`modly`** (default) — drives your own [Modly](https://github.com/badgids/modly)
  install. Set `STILINDEX_MODLY_DIR` to your checkout.
- **`comfy`** — runs **TRELLIS.2** in your own [ComfyUI](https://www.comfy.org/)
  server. STILINDEX installs and downloads nothing for this: your ComfyUI owns
  Python, the weights, and any gated access (TRELLIS.2 uses Meta's DINOv3, which
  you accept and download through ComfyUI once). STILINDEX only uploads the look
  image, queues a workflow, and fetches the resulting `.glb`.

To use the ComfyUI engine:

1. Install a TRELLIS.2 image-to-3D node pack in ComfyUI. On Apple Silicon the
   MLX packs (for example `ComfyUI-Trellis2Apple`) or ComfyUI's native trellis2
   run without an NVIDIA card; on CUDA machines use the standard pack.
2. Download the TRELLIS.2 weights through ComfyUI's model manager, accepting the
   DINOv3 gate on Hugging Face when prompted.
3. Start ComfyUI and set `STILINDEX_LOCAL_3D_ENGINE=comfy`. Point
   `STILINDEX_COMFY_URL` at the server if it is not the default, and set
   `STILINDEX_COMFY_3D_NODE`/`_INPUT` to the node pack's image-to-3D node and its
   model input if they differ from the defaults.

The committed workflow
(`apps/web/lib/local-3d/comfy-trellis-workflow.json`) is a **starting point** to
adapt to your node pack's exact class names, like the 2D ComfyUI workflow — there
is no bundled server to verify it against. A build takes minutes (sometimes many,
on a 16 GB machine), unlike the seconds-fast cloud call.

## Which backend needs what

| Backend | Needs | Cost |
|---|---|---|
| agent-browser | A Chrome: either `AGENT_BROWSER_EXECUTABLE_PATH` or `pnpm --filter @stilindex/worker exec agent-browser install` | None |
| Obscura | The binary on `PATH`. Download a pinned release and verify its checksum yourself; STILINDEX never downloads it | None |
| Cloudflare Browser Run | Both Cloudflare variables | Your Cloudflare account; structured extraction also bills Workers AI |
| browser-use | `uv` and one model key | Your model provider |

The worker logs which backends it found when it starts, and the Stores page
shows the same list with the reason for each one that is unavailable.

Credentials are read by the worker only. They are never written to the
database, the logs or the browser.
