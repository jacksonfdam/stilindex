#!/usr/bin/env bash
# Starts STILINDEX on this machine: the web app and the crawl worker.
#
#   ./run.sh                     start on http://127.0.0.1:3000
#   PORT=3100 ./run.sh           use another port
#   STILINDEX_SKIP_BROWSER=1     do not download Chrome for agent-browser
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
    fail 'pnpm was not found. Run "corepack enable" (it comes with Node.js) and run ./run.sh again.'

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

check_prerequisites
echo "Prerequisites look good."
