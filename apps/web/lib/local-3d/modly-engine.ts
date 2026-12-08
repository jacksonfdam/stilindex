import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { realExec, RunnerError, type Exec } from '@stilindex/parsers';
import { Model3dError, type Local3dEngine, type Model3dInput } from './engine';
import { classifyModlyFailure, modlyArgs } from './modly-cli';
import type { Local3dStatus } from './status';

/** A generous backstop; the run manager stops a build at its own time limit well before this. */
const EXEC_BACKSTOP_MS = 30 * 60_000;
const DEFAULT_BASE_URL = 'http://127.0.0.1:8765';
const OFFLINE: Local3dStatus = { usable: false, code: 'offline', message: 'Start Modly, then reload.' };

export interface ModlyEngineDeps {
  exec: Exec;
  python: string;
  /** Absolute path to Modly's `agent.py`, or null when STILINDEX_MODLY_DIR is unset/missing. */
  agent: string | null;
  /** A Modly model id, or the literal `auto`. */
  model: string;
  baseUrl?: string;
}

const baseUrlFlag = (baseUrl?: string): string[] => (baseUrl ? ['--base-url', baseUrl] : []);

function healthDown(stdout: string): boolean {
  try {
    return (JSON.parse(stdout) as { ok?: boolean }).ok === false;
  } catch {
    return false;
  }
}

function installedModels(stdout: string): unknown[] {
  try {
    const models = (JSON.parse(stdout) as { models?: unknown[] }).models;
    return Array.isArray(models) ? models : [];
  } catch {
    return [];
  }
}

async function computeStatus(deps: ModlyEngineDeps): Promise<Local3dStatus> {
  if (!deps.agent) {
    return { usable: false, code: 'missing', message: 'Set STILINDEX_MODLY_DIR to your Modly checkout.' };
  }
  const agent = deps.agent;
  const run = (args: string[]) =>
    deps.exec(deps.python, [agent, ...baseUrlFlag(deps.baseUrl), ...args], { timeoutMs: 30_000, maxBytes: 1_000_000 });

  try {
    const health = await run(['health']);
    if (health.exitCode !== 0 || healthDown(health.stdout)) return OFFLINE;
    const list = await run(['model', 'list']);
    if (list.exitCode !== 0) return OFFLINE;
    if (installedModels(list.stdout).length === 0) {
      return { usable: false, code: 'no-model', message: 'Install an image-to-3D model in Modly.' };
    }
    return { usable: true };
  } catch {
    return OFFLINE;
  }
}

async function generate(deps: ModlyEngineDeps, input: Model3dInput): Promise<void> {
  if (!deps.agent) throw new Model3dError('local-missing', 'Set STILINDEX_MODLY_DIR to your Modly checkout.');

  let result: { stdout: string; stderr: string; exitCode: number };
  try {
    result = await deps.exec(
      deps.python,
      [deps.agent, ...modlyArgs({ image: input.image, output: input.output, model: deps.model, baseUrl: deps.baseUrl })],
      { timeoutMs: EXEC_BACKSTOP_MS, maxBytes: 8_000_000, signal: input.signal },
    );
  } catch (error) {
    if (error instanceof RunnerError && (error.code === 'cancelled' || error.code === 'timeout')) {
      throw new Model3dError('timeout', 'The build was stopped.');
    }
    if (error instanceof RunnerError && error.code === 'missing') {
      throw new Model3dError('local-missing', 'Start Modly, then try again.');
    }
    throw new Model3dError('bad-answer', 'Modly could not be run.');
  }
  if (result.exitCode !== 0) {
    const failure = classifyModlyFailure(result.stdout, result.stderr, result.exitCode);
    throw new Model3dError(failure.code, failure.message);
  }
  if (!existsSync(input.output)) throw new Model3dError('bad-answer', 'Modly finished without a 3D model.');
}

/** An engine driving a configured Modly install. */
export function createModlyEngine(deps: ModlyEngineDeps): Local3dEngine {
  return {
    status: () => computeStatus(deps),
    generate: (input) => generate(deps, input),
  };
}

/** The Modly engine wired to the real machine. Env is read on each call, not captured. */
export function realModlyEngine(): Local3dEngine {
  const deps = (): ModlyEngineDeps => {
    const dir = process.env.STILINDEX_MODLY_DIR;
    const agentPath = dir ? join(dir, 'tools', 'modly-cli', 'agent.py') : null;
    return {
      exec: realExec,
      python: process.env.STILINDEX_MODLY_PYTHON || 'python3',
      agent: agentPath && existsSync(agentPath) ? agentPath : null,
      model: process.env.STILINDEX_MODLY_MODEL || 'auto',
      baseUrl: process.env.STILINDEX_MODLY_URL || DEFAULT_BASE_URL,
    };
  };
  return {
    status: () => computeStatus(deps()),
    generate: (input) => generate(deps(), input),
  };
}
