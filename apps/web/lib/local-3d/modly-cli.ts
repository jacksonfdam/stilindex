import type { TryOnErrorCode } from '@/lib/tryon/provider';

/**
 * The Modly agent-CLI arguments for one image-to-3D build, after the
 * `agent.py` path. `--base-url` is a global flag, so it comes before the
 * `generate` subcommand. `model` is a Modly model id or the literal `auto`.
 */
export interface ModlyGenerateInput {
  image: string;
  output: string;
  model: string;
  baseUrl?: string;
}

export function modlyArgs(input: ModlyGenerateInput): string[] {
  return [
    ...(input.baseUrl ? ['--base-url', input.baseUrl] : []),
    'generate',
    '--image',
    input.image,
    '--output',
    input.output,
    '--format',
    'glb',
    '--model',
    input.model,
  ];
}

export interface ModlyFailure {
  code: TryOnErrorCode;
  message: string;
}

const OUT_OF_MEMORY = /out of memory|failed to allocate|MTLBuffer|insufficient memory|CUDA out of memory/i;

/** What went wrong, from the Modly CLI's output, worded for the studio. */
export function classifyModlyFailure(stdout: string, stderr: string, exitCode: number): ModlyFailure {
  let code: string | undefined;
  try {
    const parsed = JSON.parse(stdout) as { ok?: boolean; code?: unknown };
    if (parsed.ok === false && typeof parsed.code === 'string') code = parsed.code;
  } catch {
    // Not JSON; fall through to the stderr heuristics.
  }

  if (code === 'API_UNAVAILABLE') {
    return { code: 'local-missing', message: 'Start Modly, then try again.' };
  }
  if (OUT_OF_MEMORY.test(stderr) || OUT_OF_MEMORY.test(stdout)) {
    return { code: 'local-memory', message: 'This computer ran out of memory for the model. Close other apps and try again.' };
  }
  return { code: 'bad-answer', message: `Modly stopped without a 3D model (exit code ${exitCode}).` };
}
