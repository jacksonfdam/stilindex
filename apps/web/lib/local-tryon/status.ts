import { realLocalEngine } from './select-engine';

/** Whether local try-on can run on this computer right now, and if not, why and what to do. */
export type LocalStatus =
  | { usable: true; untested: boolean; version: string }
  | { usable: false; code: 'unsupported' | 'not-installed' | 'outdated' | 'broken'; message: string };

let cached: Promise<LocalStatus> | null = null;

/** Forgets the remembered answer, for tests and after an install or an engine change. */
export function resetStatusCache(): void {
  cached = null;
}

/**
 * Whether the selected local engine can run right now. Worked out once per
 * process: the answer only changes when the machine or the install does.
 */
export function localTryOnStatus(): Promise<LocalStatus> {
  cached ??= realLocalEngine().status();
  return cached;
}
