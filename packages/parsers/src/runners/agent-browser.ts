import { randomUUID } from 'node:crypto';
import type { RunnerStatus } from '@stilindex/core';
import { tail, type Exec } from '../exec';
import { RunnerError, type BrowserRunner } from '../types';
import { DETECT_TIMEOUT_MS, MAX_OUTPUT_BYTES, page, versionIn } from './shared';

interface Envelope {
  success: boolean;
  data?: { url?: unknown; result?: unknown };
  error?: unknown;
}

/**
 * agent-browser: a CLI that drives a local, headless Chrome. One fetch opens
 * the page in its own session, reads the rendered document and closes the
 * session again. The browser keeps its ordinary headless identity: no
 * user-agent override, no proxy, no stealth.
 */
export function agentBrowserRunner(deps: { exec: Exec; bin: string; chromePath?: string }): BrowserRunner {
  const env = deps.chromePath ? { AGENT_BROWSER_EXECUTABLE_PATH: deps.chromePath } : undefined;

  const run = async (args: string[], timeoutMs: number): Promise<Envelope> => {
    const { stdout, stderr, exitCode } = await deps.exec(deps.bin, args, { timeoutMs, maxBytes: MAX_OUTPUT_BYTES, env });
    let envelope: Envelope;
    try {
      envelope = JSON.parse(stdout) as Envelope;
    } catch {
      if (exitCode !== 0) throw new RunnerError('exit', `agent-browser failed: ${tail(stderr) || `exit code ${exitCode}`}`);
      throw new RunnerError('bad-output', 'agent-browser returned something that is not JSON.');
    }
    if (!envelope.success) {
      throw new RunnerError('exit', `agent-browser: ${typeof envelope.error === 'string' ? envelope.error : 'the command failed'}`);
    }
    return envelope;
  };

  return {
    id: 'agent-browser',
    capabilities: { html: true, structured: false },

    async detect(): Promise<RunnerStatus> {
      try {
        const { stdout, exitCode } = await deps.exec(deps.bin, ['--version'], { timeoutMs: DETECT_TIMEOUT_MS, maxBytes: 64_000, env });
        if (exitCode !== 0) throw new RunnerError('exit', 'version check failed');
        return { id: 'agent-browser', available: true, reason: '', version: versionIn(stdout) };
      } catch {
        return { id: 'agent-browser', available: false, reason: 'Not installed. Add it with "pnpm add agent-browser".', version: null };
      }
    },

    async fetchHtml(url, options) {
      const session = ['--session', `stilindex-${randomUUID().replace(/-/g, '').slice(0, 12)}`, '--json'];
      try {
        const opened = await run([...session, 'open', url], options.timeoutMs);
        const read = await run([...session, 'eval', 'document.documentElement.outerHTML'], options.timeoutMs);
        if (typeof read.data?.result !== 'string') {
          throw new RunnerError('bad-output', 'agent-browser did not return the page.');
        }
        const finalUrl = typeof opened.data?.url === 'string' ? opened.data.url : url;
        // The CLI does not report an HTTP status; block detection reads the page instead.
        return page('agent-browser', url, finalUrl, null, read.data.result);
      } finally {
        // Always closed, so a failed crawl does not leave browsers running.
        await run([...session, 'close'], options.timeoutMs).catch(() => undefined);
      }
    },
  };
}
