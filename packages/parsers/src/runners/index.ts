import type { RunnerId, RunnerStatus } from '@stilindex/core';
import { realExec, type Exec } from '../exec';
import type { BrowserRunner } from '../types';
import { agentBrowserRunner } from './agent-browser';
import { browserUseRunner } from './browser-use';
import { cloudflareRunner } from './cloudflare';
import { obscuraRunner } from './obscura';

export { agentBrowserRunner, browserUseRunner, cloudflareRunner, obscuraRunner };

export interface RunnerDeps {
  exec?: Exec;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Path of the agent-browser launcher; defaults to finding it on PATH. */
  agentBrowserBin?: string;
  /** Path of workers/browser-use/extract.py. */
  browserUseScript?: string;
}

const realSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The four backends, configured from the environment. Which of them work is for `detect()` to say. */
export function createRunners(env: Record<string, string | undefined>, deps: RunnerDeps = {}): BrowserRunner[] {
  const exec = deps.exec ?? realExec;
  return [
    agentBrowserRunner({
      exec,
      bin: deps.agentBrowserBin ?? 'agent-browser',
      chromePath: env.AGENT_BROWSER_EXECUTABLE_PATH || undefined,
    }),
    obscuraRunner({ exec, bin: env.OBSCURA_BIN || 'obscura' }),
    cloudflareRunner({
      fetch: deps.fetch ?? fetch,
      accountId: env.CLOUDFLARE_ACCOUNT_ID || undefined,
      apiToken: env.CLOUDFLARE_API_TOKEN || undefined,
      sleep: deps.sleep ?? realSleep,
    }),
    browserUseRunner({
      exec,
      uvBin: env.UV_BIN || 'uv',
      scriptPath: deps.browserUseScript ?? 'workers/browser-use/extract.py',
      env,
    }),
  ];
}

/** Asks every backend whether it can be used right now. */
export const detectRunners = (runners: BrowserRunner[]): Promise<RunnerStatus[]> =>
  Promise.all(runners.map((runner) => runner.detect()));

/**
 * The backend a crawl should use: the store's first preferred backend that
 * is available, otherwise any available one, otherwise none.
 */
export function pickRunner(preferred: RunnerId[], statuses: RunnerStatus[], runners: BrowserRunner[]): BrowserRunner | null {
  const available = new Set(statuses.filter((status) => status.available).map((status) => status.id));
  const order = [...preferred, ...runners.map((runner) => runner.id)];
  const chosen = order.find((id) => available.has(id));
  return runners.find((runner) => runner.id === chosen) ?? null;
}
