import { describe, expect, it } from 'vitest';
import { createStopHandler } from './signals';

function setup() {
  let clock = 0;
  const calls: string[] = [];
  const handle = createStopHandler({
    stop: () => calls.push('stop'),
    force: () => calls.push('force'),
    now: () => clock,
    graceMs: 2000,
  });
  return { handle, calls, advance: (ms: number) => (clock += ms) };
}

describe('createStopHandler', () => {
  it('stops gracefully on the first signal', () => {
    const { handle, calls } = setup();
    handle();
    expect(calls).toEqual(['stop']);
  });

  it('treats a second signal right after the first as the same Ctrl+C', () => {
    // A terminal Ctrl+C reaches the worker directly and again through run.sh moments later.
    const { handle, calls, advance } = setup();
    handle();
    advance(300);
    handle();
    expect(calls).toEqual(['stop']);
  });

  it('forces the exit when asked again after the grace period', () => {
    const { handle, calls, advance } = setup();
    handle();
    advance(2500);
    handle();
    expect(calls).toEqual(['stop', 'force']);
  });
});
