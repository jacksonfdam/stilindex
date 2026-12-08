import { realLocal3dEngine } from './select-engine';

/** Whether local 3D can run on this computer right now, and if not, why and what to do. */
export type Local3dStatus =
  | { usable: true }
  | { usable: false; code: 'missing' | 'offline' | 'no-model'; message: string };

let cached: Promise<Local3dStatus> | null = null;

/** Forgets the remembered answer, for tests and after an engine change. */
export function resetLocal3dStatusCache(): void {
  cached = null;
}

/**
 * Whether the local 3D engine can run right now. A usable answer is remembered
 * for the rest of the process; a not-usable one is not, because it is transient
 * (the user may start Modly or install a model afterwards and reload), and the
 * live re-check at build time catches a backend that stops.
 */
export function local3dStatus(): Promise<Local3dStatus> {
  cached ??= realLocal3dEngine()
    .status()
    .then((status) => {
      if (!status.usable) cached = null;
      return status;
    });
  return cached;
}
