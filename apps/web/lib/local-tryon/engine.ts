import type { Category } from '@stilindex/core';
import type { TryOnErrorCode } from '@/lib/tryon/provider';
import type { LocalStatus } from './status';

/**
 * Everything one local engine needs to turn a person photo and the pieces'
 * pictures into a dressed image. The references are PNG files already written
 * to `dir`, the person first; the engine must write the finished image to
 * `output`. Aborting `signal` must stop the work.
 */
export interface GenerateInput {
  /** Absolute paths of the reference PNGs, the person first. */
  references: string[];
  layout: 'separate' | 'grid';
  order: Category[];
  prompt: string;
  size: { width: number; height: number };
  seed: number;
  /** Absolute path to write the finished PNG to. */
  output: string;
  /** The run folder, for any scratch files the engine needs. */
  dir: string;
  signal: AbortSignal;
}

/** A local run failed in a way worth telling the user about. */
export class EngineError extends Error {
  constructor(
    readonly code: TryOnErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'EngineError';
  }
}

/**
 * A backend that can dress a look on this computer. STILINDEX ships two: one
 * that drives a local ComfyUI server, and one that runs a bundled
 * stable-diffusion.cpp build. The run manager and the studio talk only to
 * this seam, so the backend can change without either of them changing.
 */
export interface LocalEngine {
  /** Whether this engine can run right now, and if not, why and what to do. */
  status(): Promise<LocalStatus>;
  /** Writes the finished image to `input.output`, or throws `EngineError`. */
  generate(input: GenerateInput): Promise<void>;
}

/** Which local engine the app runs. The bundled sd-cli is the default; ComfyUI is opt-in. */
export type EngineId = 'comfy' | 'sd-cli';

export function selectedEngineId(env: Partial<NodeJS.ProcessEnv> = process.env): EngineId {
  return env.STILINDEX_LOCAL_ENGINE === 'comfy' ? 'comfy' : 'sd-cli';
}
