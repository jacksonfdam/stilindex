# STILINDEX

[stilindex.vercel.app](https://stilindex.vercel.app)

STILINDEX is a shopping tool for Swedish fashion. You describe your style
once: fit, aesthetic, palette, the things you refuse to wear and a budget in
SEK. It then shows products and complete looks from seven Swedish stores, says
what each look costs and whether it fits your budget, shows where each piece is
sold and what the alternatives cost elsewhere, and lets you mix freely:
trousers from one store, a shirt from another. You can see a whole look, shoes
and bag included, on a photo of yourself: on your own computer when it can run
the model, or with your own fal.ai key.

It runs on your own computer. Crawling stores needs real browsers and
long-running processes, and keeping it local means your photo, your key and
your profile never leave your machine.

## Quick start

You need Node.js 22.13 or later and pnpm (run `corepack enable` once if you do
not have pnpm). On macOS and Linux:

```bash
git clone https://github.com/jacksonfdam/stilindex.git
```

```bash
cd stilindex
```

```bash
./run.sh
```

The first run installs the dependencies, downloads Chrome for the
agent-browser crawl backend, offers to install local try-on (see
[Try-on](#try-on)), creates the database and builds the app, which takes a few
minutes. Later runs start in seconds. When it prints
`STILINDEX is running at http://127.0.0.1:3000`, open that address. The app
opens on sample looks; nothing is crawled until you ask. Press Ctrl+C to stop.

- `PORT=3100 ./run.sh` uses another port.
- `STILINDEX_SKIP_BROWSER=1 ./run.sh` skips the Chrome download, for example
  when you set `AGENT_BROWSER_EXECUTABLE_PATH` to a Chrome you already have.
- `STILINDEX_LOCAL_TRYON=1 ./run.sh` installs local try-on without asking;
  `STILINDEX_LOCAL_TRYON=0` never installs it.

On Windows, use WSL or Docker.

## With Docker

```bash
docker compose up --build
```

This runs the app and the crawl worker from one image that includes Debian's
Chromium, at `http://127.0.0.1:3000` (set `STILINDEX_PORT` to change the
port). The app is reachable only from your own machine. Your data lives in the
`stilindex-data` volume and survives restarts; `docker compose down -v`
deletes it.

A fuller worker image adds Python and `uv` for the browser-use backend, and
Obscura. Obscura is published as release archives from one person's GitHub
account ([h4ckf0r0day/obscura](https://github.com/h4ckf0r0day/obscura)), so
STILINDEX never picks a version for you: choose a release archive for Linux,
check its SHA-256 yourself, and pass both:

```bash
OBSCURA_URL=<release archive URL> OBSCURA_SHA256=<its sha256> docker compose -f docker-compose.yml -f docker/compose.full.yml up --build
```

Without both values that build stops and says so.

## Crawling

A store is crawled only when you press its Crawl button on the Stores page.
A crawl reads the store's public category pages, one page at a time, for the
department in your profile. Sizes, exact stock and barcodes are read later, for
the pieces of one look, with "Check sizes and stock".

Every crawl follows the same rules, whichever backend runs it:

- No stealth: no stealth browsers or flags, no disguised fingerprints, no
  proxy rotation, no CAPTCHA solving.
- `robots.txt` is read first and disallowed paths are skipped.
- One page at a time per store, with a pause between pages and a page cap.
- Only the store's own hosts are requested.
- A challenge page, 403 or 429 ends that store's crawl as **blocked**, with the
  reason. Nothing retries around it.

**You are responsible for respecting each store's terms when you run a
crawl.** Neither the stores' terms nor their `robots.txt` files were reviewed
while building STILINDEX.

What was checked against the live stores (details in
[docs/crawl-status.md](docs/crawl-status.md)):

| Store | Status |
|---|---|
| H&M | Works through Cloudflare Browser Run: about 1 600 men's and 960 women's products, shoes included. agent-browser was refused |
| Zalando | Works through Cloudflare Browser Run: about 700 men's and 860 women's products at depth "normal", every category, brands included |
| Kappahl | Works with agent-browser and Obscura: about 100 products, also from Docker |
| Gina Tricot | Works for knitwear (womenswear only) |
| Boozt | Nothing crawlable: its robots.txt disallows the category pages |
| Carlings | Blocked: its robots.txt answered 403 |
| Lindex | Works for womenswear: about 300 products, the first 36 of each category. Lindex has no menswear |

Results depend on the backends you have and the network you crawl from: H&M
refused one backend and answered another.

## Crawl backends

The worker uses whichever backend a store prefers and your machine has. The
Stores page and `./run.sh` list what was found and what is missing.

| Backend | Needs | Cost |
|---|---|---|
| agent-browser | A Chrome: downloaded by `./run.sh`, or `AGENT_BROWSER_EXECUTABLE_PATH` | None |
| Obscura | The `obscura` binary on your `PATH` | None |
| Cloudflare Browser Run | `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` | Your Cloudflare account |
| browser-use | `uv` and one model key | Your model provider |

STILINDEX never downloads Obscura. To use it outside Docker, download a
pinned release from its releases page, verify the archive's SHA-256, and put
the binary on your `PATH` (or set `OBSCURA_BIN`).

## Try-on

The studio dresses a photo of you in a whole look, and can turn the result
into a 3D model you can turn around. It runs on your own computer when it can,
and otherwise with your own [fal.ai](https://fal.ai) key.

### On your computer

On a machine that can run it, `./run.sh` offers to install local try-on and
says how much it downloads before asking. Then the studio offers "On this
computer" first: no key, no cost, and your photo never leaves your machine.
The app downloads the pieces' pictures from the stores itself.

| Machine | Model file | Download |
|---|---|---|
| Mac with Apple Silicon, macOS 26 or later, 24 GB or more | Q8_0 | about 7.2 GB |
| Same, 16 to 23 GB (not yet tested) | Q4_0 | about 5.3 GB |
| Linux x86-64 with a separate graphics card of 8 GB or more and a Vulkan driver (not yet tested) | Q8_0 | about 7.2 GB |

It downloads, into `data/local-tryon/`, a pinned build of
[stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp) (MIT)
and the [FLUX.2 \[klein\] 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B)
model with its Qwen3 4B text encoder and VAE (all Apache 2.0), from GitHub
and Hugging Face. Every file is pinned to a release or commit and checked
against its SHA-256 before it is used; an interrupted download resumes on the
next `./run.sh`. A run takes two to six minutes on an M3 Pro. It keeps your
face and body well and handles one to three pieces; a full look of four or
five pieces usually comes out with only one or two of them applied (see
[docs/tryon-status.md](docs/tryon-status.md)). To remove it, delete
`data/local-tryon`.

The 3D step runs in the cloud (fal.ai) by default, and can instead run on your
own computer through your own Modly or ComfyUI (TRELLIS.2) install, chosen with
`STILINDEX_LOCAL_3D_ENGINE` (see
[docs/configuration.md](docs/configuration.md#local-3d-engines)). When the 3D
step uses fal.ai, building a model from an image made on your computer uploads
that image to fal.ai, and the studio says so; the local engines keep it on your
machine.

### With a fal.ai key

- Your key stays in your browser: for the tab only, or encrypted with a
  passphrase if you choose to remember it. It is sent only to this app's local
  proxy, which passes it to fal.ai and nowhere else.
- Your photo is resized and re-encoded in the browser, which removes location
  and camera details, before it is sent to fal.ai.
- Each run is charged to your fal.ai account: about $0.03 to $0.15 per image,
  depending on the image model you pick, and about $0.30 for a 3D model. The
  studio shows the price before you start.
- The image is generated: fit, length and colour are an impression, not a
  measurement. The 3D model is rebuilt from that one image; its back is
  guessed and it is not a cloth simulation.

No paid call was made while building STILINDEX, so fal.ai image quality has
not been checked. [docs/tryon-status.md](docs/tryon-status.md) lists what was verified
and how to check it yourself with `pnpm verify:tryon`.

## Configuration

Nothing needs configuring to open the app. Optional settings (crawl pause,
backend credentials, data folder) are described in
[docs/configuration.md](docs/configuration.md).

## Development

```bash
pnpm install
```

```bash
pnpm dev:all
```

`pnpm dev:all` runs the app in development mode and the worker together.
Other commands:

| Command | What it does |
|---|---|
| `pnpm test` | All tests |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript in every package |
| `pnpm db:init` | Creates the database and adds the samples if it is empty |
| `pnpm --filter @stilindex/worker backends` | Lists the crawl backends this machine has |
| `pnpm verify:tryon` | Runs try-on against fal.ai with `FAL_KEY` from `.env` (paid) |

```
apps/
  web/        the app (Next.js), local only
  worker/     the crawl worker
  landing/    the landing page (Vercel)
packages/
  core/       schemas, price and tag rules, the outfit engine
  db/         SQLite access
  parsers/    crawl backends and the seven store modules
workers/
  browser-use/  the Python script behind the browser-use backend
docker/       Dockerfile and the full Compose variant
run.sh        the start script
```

## Landing page

`apps/landing` is a single static page that explains STILINDEX and links here,
live at [stilindex.vercel.app](https://stilindex.vercel.app). Its repository
link is `REPO_URL` in `apps/landing/lib/site.ts`.

It is a Vercel project connected to this repository, with `apps/landing` as
its root directory: every push to `main` deploys it to production, and other
branches get preview deployments.

## Licence

MIT. See [LICENSE](LICENSE).
