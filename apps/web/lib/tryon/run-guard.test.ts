import { describe, expect, it } from 'vitest';
import { createRunGuard } from './run-guard';

describe('createRunGuard', () => {
  it('allows one paid run at a time', () => {
    const guard = createRunGuard();
    const first = guard.start();
    expect(first).not.toBeNull();
    expect(guard.start()).toBeNull();
    expect(guard.isRunning()).toBe(true);
    guard.finish(first!);
    expect(guard.isRunning()).toBe(false);
    expect(guard.start()).not.toBeNull();
  });

  it('stays busy after a stop until the stopped run has ended', () => {
    const guard = createRunGuard();
    const signal = guard.start()!;
    guard.cancel();
    expect(signal.aborted).toBe(true);
    expect(guard.isRunning()).toBe(true);
    expect(guard.start()).toBeNull();
    guard.finish(signal);
    expect(guard.isRunning()).toBe(false);
  });

  it('ignores an old run finishing after a new one started', () => {
    const guard = createRunGuard();
    const first = guard.start()!;
    guard.finish(first);
    const second = guard.start()!;
    guard.finish(first);
    expect(guard.isRunning()).toBe(true);
    guard.cancel();
    expect(second.aborted).toBe(true);
  });

  it('tells listeners when a run starts and ends', () => {
    const guard = createRunGuard();
    const seen: boolean[] = [];
    const unsubscribe = guard.subscribe(() => seen.push(guard.isRunning()));
    const signal = guard.start()!;
    guard.finish(signal);
    unsubscribe();
    guard.finish(guard.start()!);
    expect(seen).toEqual([true, false]);
  });
});
