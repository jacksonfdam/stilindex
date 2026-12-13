#!/usr/bin/env bash
# Starts STILINDEX on this machine: the web app and the crawl worker.
#
#   ./run.sh                     start on http://127.0.0.1:3000
#   PORT=3100 ./run.sh           use another port
#   STILINDEX_SKIP_BROWSER=1     do not download Chrome for agent-browser
#   STILINDEX_LOCAL_TRYON=1      install local try-on without asking (0: never)
#   STILINDEX_ANALYSIS_MODEL=…   Ollama vision model for the photo report (default: gemma4:12b)
#
# Written for Bash 3.2 (the version macOS ships), so it avoids newer features.
set -euo pipefail

cd "$(dirname "$0")"

REQUIRED_MAJOR=22
REQUIRED_MINOR=13
PORT="${PORT:-3000}"

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

check_prerequisites() {
  command -v node >/dev/null 2>&1 ||
    fail "Node.js was not found. Install Node.js ${REQUIRED_MAJOR}.${REQUIRED_MINOR} or later from https://nodejs.org and run ./run.sh again."

  local version major rest minor
  version="$(node --version)"
  version="${version#v}"
  major="${version%%.*}"
  rest="${version#*.}"
  minor="${rest%%.*}"
  case "${major}${minor}" in
    '' | *[!0-9]*) fail "Could not read the Node.js version (${version})." ;;
  esac
  if [ "$major" -lt "$REQUIRED_MAJOR" ] || { [ "$major" -eq "$REQUIRED_MAJOR" ] && [ "$minor" -lt "$REQUIRED_MINOR" ]; }; then
    fail "STILINDEX needs Node.js ${REQUIRED_MAJOR}.${REQUIRED_MINOR} or later (found v${version}). Install it from https://nodejs.org and run ./run.sh again."
  fi

  command -v pnpm >/dev/null 2>&1 ||
    fail 'pnpm was not found. Install it with "npm install -g pnpm@10" and run ./run.sh again.'

  case "$PORT" in
    '' | *[!0-9]*) fail "PORT must be a number between 1024 and 65535." ;;
  esac
  if [ "$PORT" -lt 1024 ] || [ "$PORT" -gt 65535 ]; then
    fail "PORT must be a number between 1024 and 65535."
  fi

  # Try to listen on the port the app will use; anything already there makes this fail.
  if ! node -e '
    const server = require("node:net").createServer();
    server.once("error", () => process.exit(1));
    server.listen(Number(process.argv[1]), "127.0.0.1", () => server.close(() => process.exit(0)));
  ' "$PORT"; then
    fail "Port ${PORT} is already in use. Stop what is using it, or pick another port: PORT=3100 ./run.sh"
  fi
}

# pnpm runs each package from its own folder, so a relative data folder would mean a different place to each process.
DATA_DIR="${STILINDEX_DATA_DIR:-data}"
case "$DATA_DIR" in
  /*) ;;
  *) DATA_DIR="${PWD}/${DATA_DIR}" ;;
esac
export STILINDEX_DATA_DIR="$DATA_DIR"

# The onboarding photo report reads a local Ollama vision model. Default to the
# recommended one; set STILINDEX_ANALYSIS_MODEL before ./run.sh to use another.
export STILINDEX_ANALYSIS_MODEL="${STILINDEX_ANALYSIS_MODEL:-gemma4:12b}"

warn() {
  printf '%s\n' "$*" >&2
}

# Chrome for agent-browser is downloaded once. A failure is not fatal: the app runs on samples without it.
install_chrome() {
  if [ "${STILINDEX_SKIP_BROWSER:-}" = "1" ]; then
    echo "Skipping the Chrome download (STILINDEX_SKIP_BROWSER=1)."
    return
  fi
  if [ -n "${AGENT_BROWSER_EXECUTABLE_PATH:-}" ] || { [ -f .env ] && grep -Eq '^AGENT_BROWSER_EXECUTABLE_PATH=.+' .env; }; then
    return
  fi
  if [ -f "${DATA_DIR}/.chrome-installed" ]; then
    return
  fi
  echo "Downloading Chrome for agent-browser (first run only)…"
  if pnpm --filter @stilindex/worker exec agent-browser install; then
    mkdir -p "$DATA_DIR"
    touch "${DATA_DIR}/.chrome-installed"
  else
    warn "Chrome for agent-browser could not be installed. STILINDEX will still start on sample looks; crawling needs a browser backend. Try again later, or set AGENT_BROWSER_EXECUTABLE_PATH in .env (see docs/configuration.md)."
  fi
}

# Local try-on is offered on machines that can run it. The installer asks, and never stops the start.
install_local_tryon() {
  pnpm local-tryon ||
    warn "Local try-on could not be installed. STILINDEX will still start; try-on can use a fal.ai key."
}

# The production build is redone only when the code may have changed since the last one. The stamp
# lives inside the build it describes and is removed before every build, so a build of edited code
# is never taken for a build of the commit.
build_if_needed() {
  local stamp="apps/web/.next/.stilindex-head" head=""
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1 && [ -z "$(git status --porcelain 2>/dev/null)" ]; then
    head="$(git rev-parse HEAD)"
  fi
  if [ -n "$head" ] && [ -f apps/web/.next/BUILD_ID ] && [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$head" ]; then
    return
  fi
  echo "Building the app (first run, or the code changed)…"
  rm -f "$stamp"
  pnpm --filter @stilindex/web build
  if [ -n "$head" ]; then
    printf '%s\n' "$head" >"$stamp"
  fi
}

WEB_PID=""
WORKER_PID=""

alive() {
  [ -n "$1" ] && kill -0 "$1" 2>/dev/null
}

# Sends a signal to a process and everything it started (pnpm starts node, which may start more).
signal_tree() {
  local signal="$1" pid="$2" child
  if command -v pgrep >/dev/null 2>&1; then
    for child in $(pgrep -P "$pid" 2>/dev/null || true); do
      signal_tree "$signal" "$child"
    done
  fi
  kill "-${signal}" "$pid" 2>/dev/null || true
}

stop_children() {
  local pid waited=0
  for pid in $WEB_PID $WORKER_PID; do
    signal_tree TERM "$pid"
  done
  while [ "$waited" -lt 10 ] && { alive "$WEB_PID" || alive "$WORKER_PID"; }; do
    sleep 1
    waited=$((waited + 1))
  done
  for pid in $WEB_PID $WORKER_PID; do
    if alive "$pid"; then signal_tree KILL "$pid"; fi
  done
  WEB_PID=""
  WORKER_PID=""
}

on_signal() {
  trap - INT TERM
  echo "Stopping STILINDEX…"
  stop_children
  exit 0
}

# Ends the script, stopping the other process, as soon as either one stops.
check_children() {
  if ! alive "$WEB_PID"; then
    warn "The web app stopped."
    stop_children
    exit 1
  fi
  if ! alive "$WORKER_PID"; then
    warn "The worker stopped."
    stop_children
    exit 1
  fi
}

wait_until_ready() {
  local tries=0
  while [ "$tries" -lt 120 ]; do
    check_children
    if node -e 'fetch(process.argv[1]).then((r) => process.exit(r.status < 500 ? 0 : 1), () => process.exit(1))' "http://127.0.0.1:${PORT}/" 2>/dev/null; then
      return
    fi
    sleep 1
    tries=$((tries + 1))
  done
  fail "The app did not answer on port ${PORT} within two minutes."
}

check_prerequisites

pnpm install --frozen-lockfile
install_chrome
install_local_tryon
pnpm db:init
build_if_needed
pnpm --filter @stilindex/worker backends || true

# The onboarding photo report is optional: it needs a local Ollama vision model.
# Missing it just keeps the text style quiz, so this is a note, never an error.
if ! curl -fsS "http://127.0.0.1:11434/api/tags" >/dev/null 2>&1; then
  echo "Note: onboarding's photo style report needs Ollama running with the ${STILINDEX_ANALYSIS_MODEL} vision model ('ollama pull ${STILINDEX_ANALYSIS_MODEL}'). Without it, onboarding uses the text quiz. See docs/configuration.md."
fi

trap on_signal INT TERM
trap stop_children EXIT

pnpm --filter @stilindex/web exec next start -H 127.0.0.1 -p "$PORT" &
WEB_PID=$!
pnpm --filter @stilindex/worker start &
WORKER_PID=$!

wait_until_ready
echo "STILINDEX is running at http://127.0.0.1:${PORT}. Press Ctrl+C to stop."

while true; do
  check_children
  sleep 1
done
