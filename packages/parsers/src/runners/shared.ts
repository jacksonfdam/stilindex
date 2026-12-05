import type { RunnerId } from '@stilindex/core';
import type { PageResult } from '../types';

/** The most output a backend may print for one page. */
export const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;

/** How long a quick check such as `--version` may take. */
export const DETECT_TIMEOUT_MS = 10_000;

export const page = (runner: RunnerId, url: string, finalUrl: string, status: number | null, html: string): PageResult => ({
  url,
  finalUrl,
  status,
  html,
  runner,
  fetchedAt: new Date().toISOString(),
});

/** The first thing that looks like a version number in a program's `--version` output. */
export const versionIn = (text: string): string | null => /\d+\.\d+(?:\.\d+)?/.exec(text)?.[0] ?? null;
