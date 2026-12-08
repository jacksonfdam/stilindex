import { afterEach, describe, expect, it } from 'vitest';
import type { Local3dEngine } from './engine';
import { useLocal3dEngine } from './select-engine';
import { local3dStatus, resetLocal3dStatusCache } from './status';

afterEach(() => {
  resetLocal3dStatusCache();
  useLocal3dEngine(undefined);
});

describe('local3dStatus', () => {
  it('asks the engine once and remembers the answer until reset', async () => {
    let calls = 0;
    const counting: Local3dEngine = {
      status: async () => {
        calls += 1;
        return { usable: true };
      },
      generate: async () => undefined,
    };
    useLocal3dEngine(counting);

    expect(await local3dStatus()).toMatchObject({ usable: true });
    await local3dStatus();
    expect(calls).toBe(1);

    resetLocal3dStatusCache();
    await local3dStatus();
    expect(calls).toBe(2);
  });

  it('does not remember a not-usable answer, so it recovers after Modly starts', async () => {
    let usable = false;
    let calls = 0;
    const flaky: Local3dEngine = {
      status: async () => {
        calls += 1;
        return usable ? { usable: true } : { usable: false, code: 'offline', message: 'start Modly' };
      },
      generate: async () => undefined,
    };
    useLocal3dEngine(flaky);

    expect(await local3dStatus()).toMatchObject({ usable: false, code: 'offline' });
    // Modly starts; a reload must re-probe rather than return the remembered "offline".
    usable = true;
    expect(await local3dStatus()).toMatchObject({ usable: true });
    expect(calls).toBe(2);
  });
});
