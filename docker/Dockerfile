# STILINDEX in a container: the web app and the crawl worker share this image.
#
#   app   Node.js, the built app, and Debian's Chromium for agent-browser
#   full  app plus Python, uv (for the browser-use backend) and a pinned Obscura
#
# Build through docker-compose.yml rather than by hand.

FROM node:22.23.5-bookworm-slim AS base
# pnpm is fetched once, here, into a folder every user can read, so containers never download it at start.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    COREPACK_HOME=/opt/corepack
RUN corepack enable \
  && corepack prepare pnpm@10.33.0 --activate \
  && chmod -R a+rX /opt/corepack
WORKDIR /app

# Dependencies first, so a code change does not reinstall them.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/parsers/package.json packages/parsers/
RUN pnpm install --frozen-lockfile --filter '!@stilindex/landing'

FROM deps AS build
COPY . .
RUN pnpm --filter @stilindex/web build

FROM build AS app
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-liberation \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    STILINDEX_DATA_DIR=/data \
    AGENT_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium
# The app writes its cache and the data volume as the unprivileged node user.
RUN mkdir -p /data && chown node:node /data && chown -R node:node /app/apps/web/.next
USER node
VOLUME ["/data"]
EXPOSE 3000

FROM app AS full
USER root
COPY --from=ghcr.io/astral-sh/uv:0.9.18 /uv /uvx /usr/local/bin/
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*
# Obscura is published as release archives by one person's account, so it is
# only installed from an archive whose checksum you supply (see README).
ARG OBSCURA_URL=""
ARG OBSCURA_SHA256=""
RUN if [ -z "$OBSCURA_URL" ] || [ -z "$OBSCURA_SHA256" ]; then \
      echo "Set OBSCURA_URL and OBSCURA_SHA256 to a pinned Obscura release (see README)." >&2; exit 1; \
    fi \
  && curl -fsSL "$OBSCURA_URL" -o /tmp/obscura.tar.gz \
  && echo "$OBSCURA_SHA256  /tmp/obscura.tar.gz" | sha256sum -c - \
  && tar -xzf /tmp/obscura.tar.gz -C /usr/local/bin obscura \
  && rm /tmp/obscura.tar.gz \
  && obscura --version
USER node
