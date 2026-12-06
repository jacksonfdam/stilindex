import { afterEach, describe, expect, it, vi } from 'vitest';
import { encryptKey, VAULT_KEY } from '@/lib/tryon/key-vault';
import { memoryStorage, throwingStorage } from '@/tests/storage';

const KEY = 'fal-test-key-1234567890:abcdef';

/** Loads a fresh copy of the key store over the given storages. */
async function storeWith(session: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, local: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  vi.resetModules();
  vi.stubGlobal('window', { sessionStorage: session, localStorage: local, addEventListener() {}, removeEventListener() {} });
  return import('./useFalKey');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the key store', () => {
  it('says where the key was kept when storage works', async () => {
    const store = await storeWith(memoryStorage(), memoryStorage());
    await expect(store.saveFalKey(KEY, null)).resolves.toEqual({ tab: 'stored', device: 'none' });
    expect(store.currentFalKey()).toBe(KEY);
  });

  it('keeps the key in memory for the tab when session storage is blocked, and says so', async () => {
    const store = await storeWith(throwingStorage(), memoryStorage());
    await expect(store.saveFalKey(KEY, null)).resolves.toEqual({ tab: 'memory', device: 'none' });
    expect(store.currentFalKey()).toBe(KEY);
  });

  it('reports a remembered key that could not be saved on the device', async () => {
    const store = await storeWith(memoryStorage(), throwingStorage());
    await expect(store.saveFalKey(KEY, { passphrase: 'long enough phrase' })).resolves.toEqual({ tab: 'stored', device: 'not-saved' });
    expect(store.currentFalKey()).toBe(KEY);
  });

  it('unlocks into memory when session storage is blocked', async () => {
    const local = memoryStorage({ [VAULT_KEY]: JSON.stringify(await encryptKey(KEY, 'long enough phrase')) });
    const store = await storeWith(throwingStorage(), local);
    await expect(store.unlockFalKey('long enough phrase')).resolves.toBe('ok');
    expect(store.currentFalKey()).toBe(KEY);
  });

  it('forgets a key held in memory', async () => {
    const store = await storeWith(throwingStorage(), memoryStorage());
    await store.saveFalKey(KEY, null);
    store.forgetFalKey();
    expect(store.currentFalKey()).toBeNull();
  });
});
