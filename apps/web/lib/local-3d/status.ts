import { realLocal3dEngine } from './select-engine';

/** Whether local 3D (Modly) can run on this computer right now, and if not, why and what to do. */
export type Local3dStatus =
  | { usable: true }
  | { usable: false; code: 'missing' | 'offline' | 'no-model'; message: string };

let cached: Promise<Local3dStatus> | null = null;

/** Forgets the remembered answer, for tests and after an engine change. */
export function resetLocal3dStatusCache(): void {
  cached = null;
}

/**
 * Whether the local 3D engine can run right now. Worked out once per process:
 * the answer only changes when Modly or its install does.
 */
export function local3dStatus(): Promise<Local3dStatus> {
  cached ??= realLocal3dEngine().status();
  return cached;
}
