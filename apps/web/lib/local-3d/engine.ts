import type { TryOnErrorCode } from '@/lib/tryon/provider';
import type { Local3dStatus } from './status';

/**
 * Everything one local 3D engine needs to turn a finished look image into a
 * 3D model. `image` is an absolute PNG path already on disk; the engine must
 * write the finished `.glb` to `output`. Aborting `signal` must stop the work.
 */
export interface Model3dInput {
  /** Absolute path of the look image (PNG). */
  image: string;
  /** Absolute path to write the finished `.glb` to. */
  output: string;
  /** The run folder, for any scratch files the engine needs. */
  dir: string;
  /** When set, isolate this garment category from the image before building (a product photo worn by a model). */
  segment?: 'upper' | 'lower' | 'full';
  signal: AbortSignal;
}

/** A local 3D build failed in a way worth telling the user about. */
export class Model3dError extends Error {
  constructor(
    readonly code: TryOnErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'Model3dError';
  }
}

/**
 * A backend that can build a 3D model on this computer. STILINDEX drives one:
 * the user's own Modly install. The run manager and the status route talk only
 * to this seam, so the backend can change without either of them changing.
 */
export interface Local3dEngine {
  /** Whether this engine can run right now, and if not, why and what to do. */
  status(): Promise<Local3dStatus>;
  /** Writes the finished `.glb` to `input.output`, or throws `Model3dError`. */
  generate(input: Model3dInput): Promise<void>;
}
