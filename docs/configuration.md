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
| `STILINDEX_SAVE_PAGES` | unset | `1` makes the worker save every page a crawl reads (see below) |
| `STILINDEX_LOCAL_ENGINE` | `comfy` | Which backend dresses a look on this computer: `comfy` (a local ComfyUI server) or `sd-cli` (the bundled stable-diffusion.cpp build) |
| `STILINDEX_COMFY_URL` | `http://127.0.0.1:8188` | The local ComfyUI server the `comfy` engine calls |
| `STILINDEX_COMFY_MODEL` | `flux-2-klein-4b-Q8_0.gguf` | The diffusion model filename the workflow asks ComfyUI for |
| `STILINDEX_COMFY_VAE` | `flux2-vae.safetensors` | The VAE filename the workflow asks ComfyUI for |
| `STILINDEX_COMFY_CLIP` | `Qwen3-4B-Q4_K_M.gguf` | The text-encoder filename the workflow asks ComfyUI for |
| `STILINDEX_LOCAL_TRYON_TIMEOUT_MS` | `900000` | How long one local run may take before it is stopped |

## Local try-on with ComfyUI

With `STILINDEX_LOCAL_ENGINE=comfy` (the default), the studio can dress a look
on this computer by calling a local **ComfyUI** server instead of fal.ai. The
photo never leaves the machine and there is no per-image cost.

It needs ComfyUI already running with the FLUX.2 [klein] 4B model and its
GGUF loader/text-encoder nodes installed, reachable at `STILINDEX_COMFY_URL`.
The studio shows whether it is reachable and offers it first when it is. The
LU Labs desktop app's macOS beta does **not** expose a ComfyUI API, so it
cannot be driven this way — run ComfyUI itself (on macOS, Windows or Linux),
or set `STILINDEX_LOCAL_ENGINE=sd-cli` to use the bundled engine instead.

The workflow lives in `apps/web/lib/local-tryon/comfy-workflow.json` as a
template to adapt to your own ComfyUI node and model names.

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
