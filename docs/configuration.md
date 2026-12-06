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
