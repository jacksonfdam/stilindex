/**
 * What the worker does when asked to stop. The first signal stops it after
 * the current request. A second one within the grace period is the same
 * request arriving twice (a terminal's Ctrl+C reaches the worker directly and
 * again through run.sh), so it is ignored; a later one forces the exit.
 */
export function createStopHandler(options: {
  stop: () => void;
  force: () => void;
  now?: () => number;
  graceMs?: number;
}): () => void {
  const { stop, force, now = Date.now, graceMs = 2000 } = options;
  let firstAt: number | null = null;
  return () => {
    const at = now();
    if (firstAt === null) {
      firstAt = at;
      stop();
      return;
    }
    if (at - firstAt >= graceMs) force();
  };
}
