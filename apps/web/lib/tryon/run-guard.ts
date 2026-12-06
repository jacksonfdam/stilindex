/**
 * Keeps the studio to one paid run at a time. A run counts as running from
 * `start` until its own `finish`, even after a stop, because a stopped run may
 * still be ending on fal.ai; nothing new can start in that time.
 */
export interface RunGuard {
  /** Starts a run and returns its stop signal, or null while another run is still going. */
  start(): AbortSignal | null;
  /** Ends the run that owns `signal`; an older run ending later changes nothing. */
  finish(signal: AbortSignal): void;
  /** Stops the current run. It stays running until it finishes. */
  cancel(): void;
  isRunning(): boolean;
  subscribe(listener: () => void): () => void;
}

export function createRunGuard(): RunGuard {
  let current: AbortController | null = null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  return {
    start() {
      if (current) return null;
      current = new AbortController();
      notify();
      return current.signal;
    },
    finish(signal) {
      if (current?.signal !== signal) return;
      current = null;
      notify();
    },
    cancel() {
      current?.abort();
    },
    isRunning: () => current !== null,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
