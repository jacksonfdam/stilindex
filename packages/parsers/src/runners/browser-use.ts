import type { RunnerStatus } from '@stilindex/core';
import type { Exec } from '../exec';
import { RunnerError, type BrowserRunner } from '../types';
import { DETECT_TIMEOUT_MS, MAX_OUTPUT_BYTES, versionIn } from './shared';

/** A key for any of these lets the script drive a model the user pays for. */
const MODEL_KEYS = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GOOGLE_API_KEY'] as const;

const SETUP = 'Needs uv and one of OPENAI_API_KEY, ANTHROPIC_API_KEY or GOOGLE_API_KEY in .env.';

interface Deps {
  exec: Exec;
  uvBin: string;
  /** Absolute path of workers/browser-use/extract.py. */
  scriptPath: string;
  env: Record<string, string | undefined>;
}

/**
 * browser-use: a Python agent that reads a page with a language model. It
 * runs through `uv` against a local browser and the user's own model key.
 * The vendor's hosted browser and model are never used, so their key
 * (BROWSER_USE_API_KEY) does not make this runner available.
 */
export function browserUseRunner(deps: Deps): BrowserRunner {
  const modelEnv = (): Record<string, string> =>
    Object.fromEntries(MODEL_KEYS.flatMap((key) => (deps.env[key] ? [[key, deps.env[key] as string]] : [])));

  return {
    id: 'browser-use',
    capabilities: { html: false, structured: true },

    async detect(): Promise<RunnerStatus> {
      const unavailable: RunnerStatus = { id: 'browser-use', available: false, reason: SETUP, version: null };
      if (Object.keys(modelEnv()).length === 0) return unavailable;
      try {
        const { stdout, exitCode } = await deps.exec(deps.uvBin, ['--version'], { timeoutMs: DETECT_TIMEOUT_MS, maxBytes: 64_000 });
        return exitCode === 0 ? { id: 'browser-use', available: true, reason: '', version: versionIn(stdout) } : unavailable;
      } catch {
        return unavailable;
      }
    },

    async extractStructured(url, jsonSchema, prompt, options) {
      const { stdout, exitCode } = await deps.exec(
        deps.uvBin,
        ['run', '--script', deps.scriptPath, '--url', url, '--schema', JSON.stringify(jsonSchema), '--prompt', prompt],
        { timeoutMs: options.timeoutMs, maxBytes: MAX_OUTPUT_BYTES, env: modelEnv() },
      );

      // The script prints one JSON line last; anything before it is the agent's own chatter.
      const lastLine = stdout.trim().split('\n').at(-1) ?? '';
      let answer: { ok?: boolean; data?: unknown; error?: unknown };
      try {
        answer = JSON.parse(lastLine) as typeof answer;
      } catch {
        throw new RunnerError('bad-output', `browser-use did not return JSON${exitCode === 0 ? '' : ` (exit code ${exitCode})`}.`);
      }
      if (!answer.ok) {
        throw new RunnerError('exit', `browser-use: ${typeof answer.error === 'string' ? answer.error.slice(0, 300) : 'the run failed'}`);
      }
      return answer.data;
    },
  };
}
