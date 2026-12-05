import type { RunnerStatus } from '@stilindex/core';
import { RunnerError, type BrowserRunner } from '../types';
import { page } from './shared';

const API = 'https://api.cloudflare.com/client/v4/accounts';

/** The longest this runner waits when Cloudflare says "slow down". */
const MAX_RETRY_WAIT_MS = 30_000;
const DEFAULT_RETRY_WAIT_MS = 10_000;

interface Deps {
  fetch: typeof fetch;
  accountId?: string;
  apiToken?: string;
  sleep: (ms: number) => Promise<void>;
}

/**
 * Cloudflare Browser Run: a hosted headless browser behind a REST API, paid
 * for by the user's own Cloudflare account. `content` returns a rendered
 * page; `json` returns data matching a schema (and also bills Workers AI).
 * The API token only ever travels in the Authorization header.
 */
export function cloudflareRunner(deps: Deps): BrowserRunner {
  const call = async (action: 'content' | 'json', body: object, timeoutMs: number): Promise<unknown> => {
    if (!deps.accountId || !deps.apiToken) {
      throw new RunnerError('config', 'Cloudflare credentials are not set.');
    }
    const send = () =>
      deps.fetch(`${API}/${encodeURIComponent(deps.accountId!)}/browser-run/${action}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${deps.apiToken}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });

    let response: Response;
    try {
      response = await send();
      if (response.status === 429) {
        const seconds = Number(response.headers.get('retry-after'));
        const wait = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_RETRY_WAIT_MS;
        await deps.sleep(Math.min(wait, MAX_RETRY_WAIT_MS));
        response = await send();
      }
    } catch (error) {
      if (error instanceof RunnerError) throw error;
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new RunnerError(timedOut ? 'timeout' : 'http', timedOut ? 'Cloudflare Browser Run did not answer in time.' : 'Cloudflare Browser Run could not be reached.');
    }

    if (!response.ok) throw new RunnerError('http', `Cloudflare Browser Run answered ${response.status}.`);
    const payload = (await response.json().catch(() => null)) as { success?: boolean; result?: unknown } | null;
    if (!payload?.success) throw new RunnerError('http', 'Cloudflare Browser Run reported a failure.');
    return payload.result;
  };

  return {
    id: 'cloudflare',
    capabilities: { html: true, structured: true },

    async detect(): Promise<RunnerStatus> {
      const available = Boolean(deps.accountId && deps.apiToken);
      return {
        id: 'cloudflare',
        available,
        reason: available ? '' : 'Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.',
        version: null,
      };
    },

    async fetchHtml(url, options) {
      const result = await call('content', { url }, options.timeoutMs);
      if (typeof result !== 'string') throw new RunnerError('bad-output', 'Cloudflare Browser Run did not return a page.');
      // The API reports its own status, not the store's; block detection reads the page instead.
      return page('cloudflare', url, url, null, result);
    },

    extractStructured(url, jsonSchema, prompt, options) {
      return call('json', { url, prompt, response_format: { type: 'json_schema', json_schema: jsonSchema } }, options.timeoutMs);
    },
  };
}
