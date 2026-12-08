import { afterEach, describe, expect, it } from 'vitest';
import type { LocalEngine } from './engine';
import { useLocalEngine } from './select-engine';
import { localTryOnStatus, resetStatusCache } from './status';

afterEach(() => {
  resetStatusCache();
  useLocalEngine(undefined);
});

describe('localTryOnStatus', () => {
  it('asks the engine once and remembers the answer until reset', async () => {
    let calls = 0;
    const counting: LocalEngine = {
      status: async () => {
        calls += 1;
        return { usable: true, untested: false, version: 'x' };
      },
      generate: async () => undefined,
    };
    useLocalEngine(counting);

    expect(await localTryOnStatus()).toMatchObject({ usable: true });
    await localTryOnStatus();
    expect(calls).toBe(1);

    resetStatusCache();
    await localTryOnStatus();
    expect(calls).toBe(2);
  });
});
