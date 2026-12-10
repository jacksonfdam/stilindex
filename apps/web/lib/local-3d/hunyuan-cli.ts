import type { TryOnErrorCode } from '@/lib/tryon/provider';

/**
 * The arguments for one shape build, passed after the driver program on the
 * python command line (`python -c <driver> <...these>`). `repo` is the user's
 * Hunyuan3D-2.1 install (`STILINDEX_HUNYUAN_DIR`); `seed` keeps a build
 * repeatable.
 */
export interface HunyuanGenerateInput {
  image: string;
  output: string;
  repo: string;
  seed?: number;
  /** Run the paint pipeline after the shape build, for a PBR-textured mesh. */
  texture?: boolean;
  /** Paint memory preset: 'safe' (default on MPS), or 'low'/'normal' for a cleaner but slower texture. */
  paintPreset?: string;
  /** Raise the paint bake's render resolution without changing attention cost. */
  renderSize?: number;
  /** Raise the baked texture atlas resolution without changing attention cost. */
  textureSize?: number;
  /** Isolate this garment category from the image before the build (product photo worn by a model). */
  segment?: 'upper' | 'lower' | 'full';
  /** Paint the shape one solid colour (the garment's mean colour) instead of texturing it. */
  flatColor?: boolean;
}

export function hunyuanArgs(input: HunyuanGenerateInput): string[] {
  const args = [
    '--image',
    input.image,
    '--output',
    input.output,
    '--repo',
    input.repo,
    '--seed',
    String(input.seed ?? 0),
  ];
  if (input.texture) args.push('--texture');
  if (input.paintPreset) args.push('--paint-preset', input.paintPreset);
  if (input.renderSize) args.push('--render-size', String(input.renderSize));
  if (input.textureSize) args.push('--texture-size', String(input.textureSize));
  if (input.segment) args.push('--segment', input.segment);
  if (input.flatColor) args.push('--flat-color');
  return args;
}

export interface HunyuanFailure {
  code: TryOnErrorCode;
  message: string;
}

const OUT_OF_MEMORY = /out of memory|failed to allocate|MTLBuffer|insufficient memory|CUDA out of memory/i;

/** The driver's own exit codes: a directory, import or missing-paint-weights problem, not a run problem. */
const INSTALL_BROKEN = new Set([2, 3, 4]);

/** What went wrong, from the driver's output, worded for the studio. */
export function classifyHunyuanFailure(stdout: string, stderr: string, exitCode: number): HunyuanFailure {
  if (OUT_OF_MEMORY.test(stderr) || OUT_OF_MEMORY.test(stdout)) {
    return { code: 'local-memory', message: 'This computer ran out of memory for the model. Close other apps and try again.' };
  }
  if (INSTALL_BROKEN.has(exitCode)) {
    return { code: 'local-missing', message: 'Check your Hunyuan3D-2.1 install (STILINDEX_HUNYUAN_DIR).' };
  }
  return { code: 'bad-answer', message: `The 3D build stopped without a model (exit code ${exitCode}).` };
}
