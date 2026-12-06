# STILINDEX Plan D: Run Script, Docker, README and Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone can clone the repository and start STILINDEX with one command (`./run.sh`, or Docker Compose), read how it works in a README, and find it through a static landing page that Vercel can host.

**Architecture:** `run.sh` is a Bash 3.2-compatible script that checks prerequisites, prepares the machine once (dependencies, Chrome for agent-browser, database, production build), reports the crawl backends, then runs the web app and the worker side by side and stops both together. Docker Compose runs the same two processes from one image with Debian's Chromium. `apps/landing` is a self-contained, statically exported Next.js page that shares the app's visual language but no code.

**Tech Stack:** Bash 3.2, Node.js 22.13+, pnpm 10 workspace, tsx, Vitest, Docker with Compose v2, Next.js 16 (static export), React 19.3, Tailwind CSS 4, Geist.

**Spec:** `docs/superpowers/specs/2026-12-05-stilindex-design.md` (sections 2, 3, 5, 6, 10, 11, 13, 14, 15, 16)

## Global Constraints

- Everything written is English: code, docs, commits, UI.
- Microcommits; commits carry no assistant attribution of any kind. Stage explicit files per commit, never `git add -A`.
- Node.js 22.13 or later (the root `engines` field); pnpm 10 (`packageManager: pnpm@10.33.0`).
- The app and worker listen on `127.0.0.1` only. In Docker the container port is published on `127.0.0.1` only.
- Opens on bundled sample looks with no setup beyond the run script; nothing in `.env` is required to open the app.
- Anti-goal: a first run that fails because a store or a browser binary is unavailable.
- Anti-goal: any bot-detection evasion (no stealth flags or builds). A container sandbox option is not evasion; a stealth option is.
- The run script downloads Chrome for agent-browser (skipped when `STILINDEX_SKIP_BROWSER=1`) and never downloads Obscura. Obscura is baked only into the full Docker variant, pinned and checksum-verified.
- Vercel hosts only `apps/landing`. Deployment is a separate step the user triggers; this plan never deploys.
- The landing page's repository URL is one placeholder constant until the user supplies the real one.
- The README states that the person running a crawl is responsible for respecting each store's terms, and marks stores that could not be verified live as `unverified`.
- Never request Zalando, Boozt, Carlings or Lindex from this environment (organisation policy). Never download or run Obscura here (untrusted source): the full Docker variant is written and documented, not built.
- Writing `.env*` files is refused by the user's permission rules; `docs/configuration.md` remains the documentation of every setting (an earlier ruling) and `.env.example` is not created.

## Review Focus

1. **Port already in use** (a dev server on 3000). `run.sh` stops before installing anything, names the port and shows `PORT=3100 ./run.sh`; nothing is left half-started. (Test in Task 2.)
2. **Chrome download fails or the machine is offline.** A warning that says crawling needs a browser backend, and the app still starts on samples. (Test in Task 3.)
3. **Stopping and crashing.** Ctrl+C stops both processes with no orphan worker or browser left; if either process dies, the other is stopped and the script exits non-zero naming the one that died. (Test in Task 3; live check in Task 7.)
4. **Real-world shells and paths.** macOS ships Bash 3.2 (no `wait -n`, `mapfile` or associative arrays), and this repository's own path contains spaces. The script works from a path with spaces under Bash 3.2. (Test in Task 2 runs from a path with a space; Task 7 runs it from this checkout.)
5. **Docker reaches the app safely and keeps data.** The page answers at `http://127.0.0.1:<port>` (the app's host guard accepts it), the port is not published on other interfaces, the database and owned photos survive `docker compose down` and `up`, and the worker in its container sees Chromium. (Live check in Task 4.)

---

### Task 1: Database setup and backend report commands

**Files:**
- Create: `scripts/init-db.ts`
- Create: `apps/worker/src/report.ts`, `apps/worker/src/report.test.ts`, `apps/worker/src/doctor.ts`
- Modify: root `package.json` (script `db:init`), `apps/worker/package.json` (script `doctor`)

**Interfaces:**
- Consumes: `openDb`, `seedIfEmpty` from `@stilindex/db` (imported in the root script by relative path, as `scripts/build-sample-catalog.ts` does); `createRunners`, `detectRunners` from `@stilindex/parsers`; `readEnv` from `apps/worker/src/env.ts`; `RunnerStatus` from `@stilindex/core` (`{ id, available, reason, version }`, where `reason` already says what to do when unavailable).
- Produces: `formatBackendReport(statuses: RunnerStatus[]): string`; `pnpm db:init` (opens and seeds the database, prints `Database ready at <path>`); `pnpm --filter @stilindex/worker doctor` (prints the report, always exits 0).

- [ ] **Step 1: Write the failing test** `apps/worker/src/report.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { formatBackendReport } from './report';

describe('formatBackendReport', () => {
  it('lists available backends with their version and unavailable ones with what to do', () => {
    const text = formatBackendReport([
      { id: 'agent-browser', available: true, reason: '', version: '0.45.0' },
      { id: 'obscura', available: false, reason: 'Not installed. See docs/configuration.md.', version: null },
    ]);
    expect(text).toBe(
      'Crawl backends:\n' +
        '  ✓ agent-browser 0.45.0\n' +
        '  ✗ obscura: Not installed. See docs/configuration.md.',
    );
  });

  it('says plainly when no backend is available', () => {
    expect(formatBackendReport([{ id: 'cloudflare', available: false, reason: 'No credentials.', version: null }])).toContain(
      'No crawl backend is available yet. The app works on sample looks; crawling needs one of the backends above.',
    );
  });
});
```

- [ ] **Step 2: Run it** — `pnpm vitest run apps/worker/src/report.test.ts`. Expected: FAIL, cannot find `./report`.
- [ ] **Step 3: Implement `formatBackendReport`** in `apps/worker/src/report.ts`. A version is printed only when known.
- [ ] **Step 4: Run it** — same command. Expected: PASS.
- [ ] **Step 5: Add `apps/worker/src/doctor.ts`** — move the `agentBrowserBin` and `browserUseScript` paths out of `main.ts` into `apps/worker/src/paths.ts` as `runnerPaths(): { agentBrowserBin: string; browserUseScript: string }`, used by both `main.ts` and `doctor.ts`, so the report always describes the backends the worker really uses. `doctor.ts` reads the env with `readEnv`, creates and detects the runners, prints `formatBackendReport`, exits 0. Script in `apps/worker/package.json`: `"doctor": "tsx --env-file-if-exists=../../.env src/doctor.ts"`.
- [ ] **Step 6: Add `scripts/init-db.ts`** and root script `"db:init": "tsx scripts/init-db.ts"`. It honours `STILINDEX_DATA_DIR` through `openDb()`, seeds samples if empty, prints `Database ready at <path>`, closes the database.
- [ ] **Step 7: Verify** — `STILINDEX_DATA_DIR=$(mktemp -d) pnpm db:init` prints the path and exits 0; running it again exits 0 without reseeding; `pnpm --filter @stilindex/worker doctor` prints four lines under `Crawl backends:`. `pnpm typecheck` and `pnpm lint` exit 0.
- [ ] **Step 8: Commit** — `feat(worker): print a report of the crawl backends` (report, test, doctor, worker package.json) and `chore: add a command that creates and seeds the database` (init-db, root package.json).

---

### Task 2: `run.sh` prerequisites

**Files:**
- Create: `run.sh` (executable), `scripts/run.test.ts`
- Modify: `vitest.config.ts` (add a `scripts` project: `{ test: { name: 'scripts', include: ['scripts/**/*.test.ts'] } }`)

**Interfaces:**
- Produces: `run.sh` honouring `PORT` (default `3000`). Exact messages, each on stderr with exit code 1:
  - no Node: `Node.js was not found. Install Node.js 22.13 or later from https://nodejs.org and run ./run.sh again.`
  - old Node: `STILINDEX needs Node.js 22.13 or later (found v20.11.0). Install it from https://nodejs.org and run ./run.sh again.` (with the version actually found)
  - no pnpm: `pnpm was not found. Run "corepack enable" (it comes with Node.js) and run ./run.sh again.`
  - port taken: `Port 3000 is already in use. Stop what is using it, or pick another port: PORT=3100 ./run.sh` (with the port actually asked for)
  - bad port: `PORT must be a number between 1024 and 65535.`

Script rules: `#!/usr/bin/env bash`, `set -euo pipefail`, Bash 3.2 only (no `wait -n`, `mapfile`, `declare -A`, `${var,,}`), every path quoted, `cd` to the script's own directory first. The version and port checks run through `node -e` (the port check tries to listen on `127.0.0.1:$PORT` and reports `EADDRINUSE`). Checks run in this order and nothing is installed before all pass: Node, version, pnpm, port.

- [ ] **Step 1: Write the failing tests** `scripts/run.test.ts`. Each test copies `run.sh` into a temporary directory whose name contains a space, runs it with `bash` and a controlled `PATH` built from small stub executables written by the test, and asserts on exit code and stderr:
  - `it('stops when Node.js is missing')` — `PATH` holds only `bash`'s own directory equivalents needed (`/usr/bin:/bin`) with no `node` → exit 1, stderr equals the no-Node message.
  - `it('stops when Node.js is too old')` — stub `node` that prints `v20.11.0` for `--version` and otherwise execs nothing → exit 1, stderr contains `found v20.11.0`.
  - `it('stops when pnpm is missing')` — real `node` directory on `PATH` (from `process.execPath`), no `pnpm` → exit 1, pnpm message.
  - `it('stops before installing when the port is taken')` — the test listens on a free port, runs the script with that `PORT`, real `node` and a stub `pnpm` that appends its arguments to a log file → exit 1, port message with that number, and the stub log is empty.
  - `it('refuses a port that is not a number')` — `PORT=abc` → exit 1, bad-port message.
- [ ] **Step 2: Run** — `pnpm vitest run scripts/run.test.ts`. Expected: FAIL (no `run.sh`).
- [ ] **Step 3: Implement the prerequisite part of `run.sh`** (the rest of the script arrives in Task 3; for now it ends after the checks with `echo "Prerequisites look good."`).
- [ ] **Step 4: Run** — same command. Expected: 5 passed.
- [ ] **Step 5: Commit** — `feat: check Node, pnpm and the port before starting` (`run.sh`, `scripts/run.test.ts`, `vitest.config.ts`). Make sure the file is committed executable (`git update-index --chmod=+x run.sh` if needed; `git ls-files -s run.sh` shows `100755`).

---

### Task 3: `run.sh` setup, start and stop

**Files:**
- Modify: `run.sh`, `scripts/run.test.ts`

**Interfaces:**
- Consumes: `pnpm db:init` and `pnpm --filter @stilindex/worker doctor` (Task 1); `pnpm --filter @stilindex/worker exec agent-browser install`; `pnpm --filter @stilindex/web build`; the web app started with `pnpm --filter @stilindex/web exec next start -H 127.0.0.1 -p "$PORT"`; the worker with `pnpm --filter @stilindex/worker start`.
- Produces, in order:
  1. `pnpm install --frozen-lockfile`.
  2. Chrome for agent-browser, once: skipped when `STILINDEX_SKIP_BROWSER=1`, when `.env` or the environment sets `AGENT_BROWSER_EXECUTABLE_PATH`, or when the stamp file `<data dir>/.chrome-installed` exists (`<data dir>` is `STILINDEX_DATA_DIR` or `data`). On success the stamp is written. On failure, this warning on stderr and the script continues: `Chrome for agent-browser could not be installed. STILINDEX will still start on sample looks; crawling needs a browser backend. Try again later, or set AGENT_BROWSER_EXECUTABLE_PATH in .env (see docs/configuration.md).`
  3. `pnpm db:init`.
  4. Production build, only when needed: when `apps/web/.next/BUILD_ID` is missing, when the checkout is not a git repository, when `git status --porcelain` is not empty, or when `git rev-parse HEAD` differs from `<data dir>/.web-build`. After a build in a clean checkout, the current HEAD is written to that stamp. Printed: `Building the app (first run, or the code changed)…` when building, nothing otherwise.
  5. The backend report (`doctor`).
  6. Starts the web app and the worker in the background, waits until `http://127.0.0.1:$PORT/` answers (polled through `node -e` with `fetch`, at most 120 s), then prints `STILINDEX is running at http://127.0.0.1:$PORT. Press Ctrl+C to stop.`
  7. Supervision without `wait -n`: a loop checks both PIDs with `kill -0` every second. If one exits, it prints `The web app stopped.` or `The worker stopped.` on stderr, stops the other, and exits 1. A trap on `INT` and `TERM` prints `Stopping STILINDEX…`, sends `TERM` to both, waits for them (escalating to `KILL` after 10 s), and exits 0. An `EXIT` trap makes sure no child outlives the script. Each child runs in its own process group (`set -m`) so the signal reaches pnpm's children too.

- [ ] **Step 1: Write the failing tests** in `scripts/run.test.ts`, using a stub `pnpm` that logs its arguments and is told by environment variables what each command should do:
  - `it('keeps going when Chrome cannot be installed')` — stub fails `exec agent-browser install`; `start` commands exit at once → the run ends with exit 1 and `The web app stopped.` (or the worker), stderr contains the Chrome warning, and the stub log shows `db:init`, the build and both start commands after the failed install.
  - `it('skips Chrome when asked, or when a Chrome path is set')` — once with `STILINDEX_SKIP_BROWSER=1`, once with `AGENT_BROWSER_EXECUTABLE_PATH=/x` → the log has no `agent-browser install`.
  - `it('installs Chrome once')` — successful install writes the stamp in a temporary `STILINDEX_DATA_DIR`; a second run's log has no install.
  - `it('stops the other process and exits non-zero when one stops')` — stub web start sleeps, stub worker start exits 3 → exit 1, stderr has `The worker stopped.`, and the sleeping stub's PID (written by the stub to a file) is no longer alive.
  - `it('stops both on Ctrl+C')` — both start stubs sleep and write their PIDs; the stub web app also answers HTTP on `$PORT` (a one-line `node -e` server) so the script reaches "running"; the test sends `SIGINT` to the script → exit 0, `Stopping STILINDEX…` printed, both PIDs gone within 15 s.
- [ ] **Step 2: Run** — `pnpm vitest run scripts/run.test.ts`. Expected: the five new tests fail; the Task 2 tests still pass.
- [ ] **Step 3: Implement steps 1–7 above** in `run.sh`.
- [ ] **Step 4: Run** — same command. Expected: 10 passed.
- [ ] **Step 5: Commit** — `feat: prepare, start and stop the app and the worker from run.sh`.

---

### Task 4: Docker Compose

**Files:**
- Create: `.dockerignore`, `docker/Dockerfile`, `docker-compose.yml`, `docker/compose.full.yml`

**Interfaces:**
- Consumes: the same start commands as Task 3; `STILINDEX_DATA_DIR`; `AGENT_BROWSER_EXECUTABLE_PATH`; `OBSCURA_BIN`, `UV_BIN` (`docs/configuration.md`).
- Produces:
  - `docker compose up --build` runs services `web` and `worker` from one image `stilindex:local` (build target `app`), sharing the named volume `stilindex-data` mounted at `/data` (`STILINDEX_DATA_DIR=/data`). `web` runs `next start -H 0.0.0.0 -p 3000` inside the container and publishes `127.0.0.1:${STILINDEX_PORT:-3000}:3000`. Both read an optional `.env` (`env_file` with `required: false`).
  - `docker compose -f docker-compose.yml -f docker/compose.full.yml up --build` swaps the worker to build target `full` (image `stilindex:full`).
  - **Deviation from the spec, to be ledgered as a ruling:** the spec says `docker compose --profile full up`. A Compose profile can only add services, not replace one, so a profile would run a second worker beside the first instead of a fuller one. An override file gives the same result with one worker. Cost if wrong: the documented command differs from the spec's wording.

`docker/Dockerfile` stages:
- `base`: a pinned Node 22 bookworm-slim tag (record the exact tag), `corepack enable`.
- `deps`: copies `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` and every workspace `package.json`, runs `pnpm install --frozen-lockfile`.
- `build`: copies the source, runs `pnpm --filter @stilindex/web build`.
- `app`: installs Debian's `chromium` and `fonts-liberation` with `--no-install-recommends`, sets `AGENT_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium`, `STILINDEX_DATA_DIR=/data`, `NODE_ENV=production`, creates `/data` owned by the `node` user, runs as `node`.
- `full`: from `app`; adds `python3`, `uv` copied from the official `ghcr.io/astral-sh/uv` image at a pinned tag, and Obscura from build args `OBSCURA_URL` and `OBSCURA_SHA256`. Both are required: when either is empty the build stops with `Set OBSCURA_URL and OBSCURA_SHA256 to a pinned Obscura release (see README).` The archive is checked with `sha256sum -c` before it is unpacked to `/usr/local/bin`. Look up the project's release page (web search, not a download) to name a version in the README; set defaults in `docker/compose.full.yml` only if the project publishes checksums, otherwise leave both empty and document how to fill them.

`.dockerignore` excludes `node_modules`, `**/node_modules`, `**/.next`, `data/*.db*`, `data/owned`, `.env`, `.env.*`, `.git`, `.superpowers`, `.claude`.

- [ ] **Step 1: Write the four files.**
- [ ] **Step 2: Build and start** — `STILINDEX_PORT=3300 docker compose -p stilindex-check up --build -d`. Expected: both services running (`docker compose -p stilindex-check ps`).
- [ ] **Step 3: Check Review Focus 5.**
  - `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3300/` → `200`; the Stores page shows the worker online and agent-browser available.
  - `docker compose -p stilindex-check port web 3000` → `127.0.0.1:3300`.
  - Create a style profile in the app, `docker compose -p stilindex-check down` (without `-v`), `up -d` again, and the profile is still there.
  - Run one shallow Kappahl crawl from the Stores page. It must use agent-browser with the container's Chromium. If Chromium cannot start in the container, look up agent-browser's documented option for containers (a sandbox flag is acceptable, a stealth flag is not) and record the result. Whether Kappahl answers the container is recorded as found, never worked around.
- [ ] **Step 4: Clean up** — `docker compose -p stilindex-check down -v`.
- [ ] **Step 5: Do not build the `full` target** (it downloads Obscura); check only that `docker compose -f docker-compose.yml -f docker/compose.full.yml config` exits 0.
- [ ] **Step 6: Commit** — `feat: run the app and the worker with Docker Compose` (`.dockerignore`, `docker/Dockerfile`, `docker-compose.yml`) and `feat: add a Docker variant with browser-use and a pinned Obscura` (`docker/compose.full.yml`, and the `full` stage if it was split out).

---

### Task 5: README

**Files:**
- Create: `README.md`
- Modify: `docs/configuration.md` (add `PORT` and `STILINDEX_SKIP_BROWSER`; link back to the README)

Sections, in order (plain, short paragraphs; every command in its own fenced `bash` block):
1. **STILINDEX**: one paragraph from spec section 1 (shopping-first, seven Swedish stores, budget in SEK, mix stores, try-on with your own key); local-first and why.
2. **Quick start**: `git clone <placeholder URL>`, `cd stilindex`, `./run.sh`; what the first run does and how long it takes; opens on sample looks; `PORT` and `STILINDEX_SKIP_BROWSER`; macOS and Linux (Windows through WSL or Docker).
3. **With Docker**: `docker compose up --build`; the full variant command and the Obscura build args; data lives in the `stilindex-data` volume; `docker compose down -v` deletes it.
4. **Crawling**: crawls only when asked, per store, listing pages only, "Check sizes and stock"; the honest-crawling rules from spec section 6 in a short list; **"You are responsible for respecting each store's terms when you run a crawl."**; a store status table taken from `docs/crawl-status.md` (Kappahl works; Gina Tricot works for knitwear; H&M was blocked; Zalando, Boozt, Carlings and Lindex are `unverified`), linking to that file.
5. **Crawl backends**: the four backends, what each needs and costs (from `docs/configuration.md`), and installing Obscura yourself at a pinned version with its checksum checked.
6. **Try-on**: bring your own fal.ai key, where the key lives, costs per call, that photos are re-encoded without metadata, the honest limits from spec section 9, and a link to `docs/tryon-status.md` (no live call was verified).
7. **Configuration**: link to `docs/configuration.md`; nothing is required.
8. **Development**: `pnpm dev:all`, `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm verify:tryon`; the repository layout from spec section 5.
9. **Landing page**: what `apps/landing` is; deploying it to Vercel with `apps/landing` as the project root; set `REPO_URL` in `apps/landing/lib/site.ts` first.
10. **Licence**: MIT, link to `LICENSE`.

- [ ] **Step 1: Write `README.md` and the `docs/configuration.md` additions.**
- [ ] **Step 2: Check every command in the README** against the scripts that exist (`grep` each `pnpm` script name in the `package.json` files) and every relative link resolves to a file.
- [ ] **Step 3: Commit** — `docs: add the README` and `docs: document PORT and STILINDEX_SKIP_BROWSER`.

---

### Task 6: Landing page

**Files:**
- Create: `apps/landing/package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `app/icon.svg`, `components/CopyCommand.tsx`, `lib/site.ts`, `lib/site.test.ts`
- Modify: root `vitest.config.ts` (add `apps/landing` to `projects`)

**Interfaces:**
- Produces: `@stilindex/landing` with scripts `dev`, `build`, `lint`, `typecheck` like `apps/web`; `next.config.ts` with `output: 'export'`; `lib/site.ts` exporting:
  - `REPO_URL = 'https://github.com/your-account/stilindex'` (the placeholder, with a comment saying to replace it before deploying)
  - `RUN_COMMANDS: { label: string; command: string }[]` — `git clone ${REPO_URL}.git`, `cd stilindex`, `./run.sh`
  - `DOCKER_COMMAND = 'docker compose up --build'`

The page is self-contained: no workspace packages, so Vercel can build it with `apps/landing` as the root. Dependencies use the same versions as `apps/web` (`next`, `react`, `react-dom`, Tailwind 4, `geist`). The colour tokens, fonts and radius are copied from `apps/web/app/globals.css` (dark only, emerald primary, silver secondary text).

Content, top to bottom: a header with the wordmark and a GitHub link; a hero (what STILINDEX is in two sentences); three feature blocks (style profile and budget; prices compared across stores with mixing; try-on with your own key, optional 3D); "Run it" with the three commands and the Docker command, each with a copy button; the honest-crawling statement (no stealth, robots.txt respected, one page at a time, refusals shown as refused, the user is responsible for each store's terms); a footer with the GitHub link and MIT licence.

- [ ] **Step 1: Write the failing test** `apps/landing/lib/site.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { DOCKER_COMMAND, REPO_URL, RUN_COMMANDS } from './site';

describe('landing commands', () => {
  it('clones the repository named in one place, then runs the script', () => {
    expect(RUN_COMMANDS.map((step) => step.command)).toEqual([`git clone ${REPO_URL}.git`, 'cd stilindex', './run.sh']);
  });

  it('points at a GitHub repository over https', () => {
    expect(new URL(REPO_URL).origin).toBe('https://github.com');
  });

  it('offers the Docker command the README documents', () => {
    expect(DOCKER_COMMAND).toBe('docker compose up --build');
  });
});
```

- [ ] **Step 2: Run** — `pnpm vitest run apps/landing`. Expected: FAIL (no `./site`).
- [ ] **Step 3: Scaffold the app and implement `lib/site.ts`.** Run `pnpm install` so the lockfile includes the new package.
- [ ] **Step 4: Run** — same command. Expected: 3 passed.
- [ ] **Step 5: Implement `CopyCommand`** after running modern-web-guidance (search "copy to clipboard button"): a `<pre><code>` with the command and a button that writes it with `navigator.clipboard.writeText`, announces "Copied" through a polite live region, and, when the clipboard is unavailable or refused, selects the command text and says "Press Ctrl+C or ⌘C to copy". Minimum 44 px targets, visible focus.
- [ ] **Step 6: Build the page** in `app/page.tsx` and `app/layout.tsx` (metadata title `STILINDEX: Swedish fashion, compared`, a description, `lang="en"`, dark `color-scheme`).
- [ ] **Step 7: Verify** — `pnpm --filter @stilindex/landing build` exits 0 and writes `apps/landing/out/index.html`. Serve `out/` with a `.claude/launch.json` entry running `python3 -m http.server 3400 --bind 127.0.0.1 --directory apps/landing/out` and check in the browser: no horizontal scroll at 375, 768 and 1440 px; copy buttons copy and announce; keyboard order is sensible with visible focus; no console errors. Add `apps/landing/out/` to `.gitignore`.
- [ ] **Step 8: Commit** — `feat(landing): add the landing page app with its commands` (package, configs, `lib/site.ts`, test, root `vitest.config.ts`, `pnpm-lock.yaml`), `feat(landing): add copy buttons for the run commands` (`CopyCommand.tsx`), `feat(landing): write the landing page` (`app/*`).

---

### Task 7: Final verification

- [ ] **Step 1:** `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm vitest run && pnpm --filter @stilindex/web build && pnpm --filter @stilindex/landing build` — every command exits 0.
- [ ] **Step 2: `run.sh` from this checkout** (its path contains spaces), with a launch entry: `STILINDEX_SKIP_BROWSER=1 STILINDEX_DATA_DIR=<temp dir> PORT=3200 ./run.sh`.
  - The URL line appears and the page opens on sample looks.
  - The Stores page shows the worker online.
  - A second start skips the build.
  - Stopping the launch entry (SIGTERM) leaves no `next start` or worker process (`pgrep -f` with the port and the worker path).
  - Killing only the worker process makes the script stop the web app and exit non-zero.
  - With the dev server still on 3000, `PORT=3000 ./run.sh` stops with the port message.
- [ ] **Step 3: Walk the README** top to bottom; every command and link matches what exists.
- [ ] **Step 4: Commit fixes one per concern** and report what was and was not verified (the full Docker variant, the Chrome download on a clean machine, Windows).

---

## Execution notes

- Docker and the Debian Chromium package come from Docker Hub and Debian's mirrors, like `pnpm install` comes from npm; Obscura is the only binary from a personal account and is never fetched here.
- `agent-browser install` downloads Chrome for Testing from Google. Task 3 tests that path with a stub; Task 7 uses `STILINDEX_SKIP_BROWSER=1`, so no real download happens in this plan.
