import type { RunnerStatus } from '@stilindex/core';
import { tail, type Exec } from '../exec';
import { RunnerError, type BrowserRunner } from '../types';
import { DETECT_TIMEOUT_MS, MAX_OUTPUT_BYTES, page, versionIn } from './shared';

/**
 * Obscura: a small headless browser shipped as a single binary. Only its
 * plain `fetch` command is used. Its stealth mode needs a separate build and
 * a flag; neither is ever used here.
 */
export function obscuraRunner(deps: { exec: Exec; bin: string }): BrowserRunner {
  return {
    id: 'obscura',
    capabilities: { html: true, structured: false },

    async detect(): Promise<RunnerStatus> {
      try {
        const { stdout, exitCode } = await deps.exec(deps.bin, ['--version'], { timeoutMs: DETECT_TIMEOUT_MS, maxBytes: 64_000 });
        if (exitCode !== 0) throw new RunnerError('exit', 'version check failed');
        return { id: 'obscura', available: true, reason: '', version: versionIn(stdout) };
      } catch {
        return {
          id: 'obscura',
          available: false,
          reason: 'Not on PATH. Install Obscura and verify its checksum (see README).',
          version: null,
        };
      }
    },

    async fetchHtml(url, options) {
      const { stdout, stderr, exitCode } = await deps.exec(deps.bin, ['fetch', url, '--dump', 'html'], {
        timeoutMs: options.timeoutMs,
        maxBytes: MAX_OUTPUT_BYTES,
      });
      if (exitCode !== 0) throw new RunnerError('exit', `Obscura failed: ${tail(stderr) || `exit code ${exitCode}`}`);
      return page('obscura', url, url, null, stdout);
    },
  };
}
