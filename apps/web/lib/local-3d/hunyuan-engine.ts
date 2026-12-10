import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { realExec, RunnerError, type Exec } from '@stilindex/parsers';
import { Model3dError, type Local3dEngine, type Model3dInput } from './engine';
import { classifyHunyuanFailure, hunyuanArgs } from './hunyuan-cli';
import { HUNYUAN_DRIVER } from './hunyuan-driver';
import type { Local3dStatus } from './status';

/** A generous backstop; the run manager stops a build at its own time limit well before this. */
const EXEC_BACKSTOP_MS = 30 * 60_000;

/** The shape checkpoint a shape-only install downloads; its presence is what `no-model` checks for. */
const SHAPE_CKPT = ['weights', 'Hunyuan3D-2.1', 'hunyuan3d-dit-v2-1', 'model.fp16.ckpt'];

/** The paint UNet and the super-resolution checkpoint: both are needed before `--texture` is worth passing. */
const PAINT_CKPT = ['weights', 'Hunyuan3D-2.1', 'hunyuan3d-paintpbr-v2-1', 'unet', 'diffusion_pytorch_model.bin'];
const ESRGAN_CKPT = ['Hunyuan3D-2.1', 'hy3dpaint', 'ckpt', 'RealESRGAN_x4plus.pth'];

export interface HunyuanEngineDeps {
  exec: Exec;
  /** The install's virtualenv python, or null when STILINDEX_HUNYUAN_DIR is unset or the venv is missing. */
  python: string | null;
  /** The Hunyuan3D-2.1 install directory (STILINDEX_HUNYUAN_DIR), or null when unset/missing. */
  repo: string | null;
  /** Whether the shape weights are on disk. */
  weightsPresent: boolean;
  /** Whether to run the paint pipeline for a PBR-textured mesh (paint weights present and not switched off). */
  texture?: boolean;
  /** Paint memory preset ('safe' default; 'low'/'normal' = cleaner but slower, via the port's chunked-attention path). */
  paintPreset?: string;
  /** Paint bake overrides that do not change attention cost. */
  renderSize?: number;
  textureSize?: number;
  seed?: number;
}

function computeStatus(deps: HunyuanEngineDeps): Local3dStatus {
  if (!deps.repo || !deps.python) {
    return { usable: false, code: 'missing', message: 'Set STILINDEX_HUNYUAN_DIR to your Hunyuan3D-2.1 install.' };
  }
  if (!deps.weightsPresent) {
    return { usable: false, code: 'no-model', message: 'Download the Hunyuan3D shape weights (run ./install.sh in the install).' };
  }
  return { usable: true };
}

async function generate(deps: HunyuanEngineDeps, input: Model3dInput): Promise<void> {
  if (!deps.python || !deps.repo) {
    throw new Model3dError('local-missing', 'Set STILINDEX_HUNYUAN_DIR to your Hunyuan3D-2.1 install.');
  }

  // An isolated garment (a per-piece build, which sets segment) textures as noise on MPS,
  // so paint it one solid colour instead; the dressed look (no segment) keeps the paint pipeline.
  const garmentOnly = Boolean(input.segment);

  let result: { stdout: string; stderr: string; exitCode: number };
  try {
    result = await deps.exec(
      deps.python,
      ['-c', HUNYUAN_DRIVER, ...hunyuanArgs({ image: input.image, output: input.output, repo: deps.repo, seed: deps.seed, texture: garmentOnly ? false : deps.texture, paintPreset: deps.paintPreset, renderSize: deps.renderSize, textureSize: deps.textureSize, segment: input.segment, flatColor: garmentOnly })],
      { timeoutMs: EXEC_BACKSTOP_MS, maxBytes: 8_000_000, signal: input.signal },
    );
  } catch (error) {
    if (error instanceof RunnerError && (error.code === 'cancelled' || error.code === 'timeout')) {
      throw new Model3dError('timeout', 'The build was stopped.');
    }
    if (error instanceof RunnerError && error.code === 'missing') {
      throw new Model3dError('local-missing', 'Check your Hunyuan3D-2.1 install (STILINDEX_HUNYUAN_DIR).');
    }
    throw new Model3dError('bad-answer', 'The 3D build could not be run.');
  }
  if (result.exitCode !== 0) {
    const failure = classifyHunyuanFailure(result.stdout, result.stderr, result.exitCode);
    throw new Model3dError(failure.code, failure.message);
  }
  if (!existsSync(input.output)) throw new Model3dError('bad-answer', 'The 3D build finished without a model.');
}

/** An engine driving a configured Hunyuan3D-2.1 install. */
export function createHunyuanEngine(deps: HunyuanEngineDeps): Local3dEngine {
  return {
    status: async () => computeStatus(deps),
    generate: (input) => generate(deps, input),
  };
}

/** The Hunyuan3D engine wired to the real machine. Env is read on each call, not captured. */
export function realHunyuanEngine(): Local3dEngine {
  const deps = (): HunyuanEngineDeps => {
    const repo = process.env.STILINDEX_HUNYUAN_DIR || null;
    const pythonPath = process.env.STILINDEX_HUNYUAN_PYTHON || (repo ? join(repo, 'venv', 'bin', 'python') : null);
    const python = pythonPath && existsSync(pythonPath) ? pythonPath : null;
    const paintPresent = repo ? existsSync(join(repo, ...PAINT_CKPT)) && existsSync(join(repo, ...ESRGAN_CKPT)) : false;
    // Texturing is on whenever its weights are installed, unless switched off with STILINDEX_HUNYUAN_TEXTURE=0.
    const texture = paintPresent && process.env.STILINDEX_HUNYUAN_TEXTURE !== '0';
    return {
      exec: realExec,
      python,
      repo: repo && existsSync(repo) ? repo : null,
      weightsPresent: repo ? existsSync(join(repo, ...SHAPE_CKPT)) : false,
      texture,
      // Default preset is the driver's own choice (safe on MPS); STILINDEX_HUNYUAN_PAINT_PRESET=low opts into
      // the cleaner, slower chunked path. The two sizes raise bake resolution without changing attention cost.
      paintPreset: process.env.STILINDEX_HUNYUAN_PAINT_PRESET || undefined,
      renderSize: process.env.STILINDEX_HUNYUAN_RENDER_SIZE ? Number(process.env.STILINDEX_HUNYUAN_RENDER_SIZE) : undefined,
      textureSize: process.env.STILINDEX_HUNYUAN_TEXTURE_SIZE ? Number(process.env.STILINDEX_HUNYUAN_TEXTURE_SIZE) : undefined,
      seed: process.env.STILINDEX_HUNYUAN_SEED ? Number(process.env.STILINDEX_HUNYUAN_SEED) : undefined,
    };
  };
  return {
    status: async () => computeStatus(deps()),
    generate: (input) => generate(deps(), input),
  };
}
