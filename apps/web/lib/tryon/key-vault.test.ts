import { describe, expect, it } from 'vitest';
import { memoryStorage, throwingStorage } from '@/tests/storage';
import {
  FAL_KEY_PATTERN,
  decryptKey,
  encryptKey,
  forgetKey,
  readSessionKey,
  readVault,
  saveSessionKey,
  saveVault,
} from './key-vault';

const KEY = 'fal-key-1234567890:abcdef';

describe('encrypted vault', () => {
  it('round-trips a key with the right passphrase', async () => {
    const vault = await encryptKey(KEY, 'correct horse');
    expect(vault).toMatchObject({ v: 1 });
    expect(JSON.stringify(vault)).not.toContain(KEY);
    expect(await decryptKey(vault, 'correct horse')).toBe(KEY);
  });

  it('uses a fresh salt and IV every time', async () => {
    const a = await encryptKey(KEY, 'pass phrase');
    const b = await encryptKey(KEY, 'pass phrase');
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it('reports a wrong passphrase and a corrupted vault differently', async () => {
    const vault = await encryptKey(KEY, 'right one');
    await expect(decryptKey(vault, 'wrong one')).rejects.toMatchObject({ code: 'wrong-passphrase' });
    await expect(decryptKey({ ...vault, ciphertext: 'AAAAAAAAAAAAAAAAAAAAAAAA' }, 'right one')).rejects.toMatchObject({ code: 'wrong-passphrase' });
    for (const bad of [null, 'x', { v: 2 }, { ...vault, salt: 123 }, { ...vault, iv: '' }, { ...vault, ciphertext: '***' }]) {
      await expect(decryptKey(bad, 'right one')).rejects.toMatchObject({ code: 'corrupt' });
    }
  });

  it('stores and reads the vault, and reads a hand-edited one as corrupt', async () => {
    const local = memoryStorage();
    const vault = await encryptKey(KEY, 'right one');
    saveVault(local, vault);
    expect(readVault(local)).toEqual(vault);
    expect(readVault(memoryStorage({ 'stilindex.fal.vault': '{"v":1,"salt":5}' }))).toBe('corrupt');
    expect(readVault(memoryStorage({ 'stilindex.fal.vault': 'not json' }))).toBe('corrupt');
    expect(readVault(memoryStorage())).toBeNull();
    expect(readVault(null)).toBeNull();
    expect(readVault(throwingStorage())).toBeNull();
  });
});

describe('session key', () => {
  it('keeps the plain key in session storage only, and forgets both', async () => {
    const session = memoryStorage();
    const local = memoryStorage();
    saveSessionKey(session, KEY);
    expect(readSessionKey(session)).toBe(KEY);
    expect(local.dump()).toEqual({});

    saveVault(local, await encryptKey(KEY, 'right one'));
    forgetKey(session, local);
    expect(readSessionKey(session)).toBeNull();
    expect(local.dump()).toEqual({});
  });

  it('tolerates missing or blocked storage', () => {
    expect(readSessionKey(null)).toBeNull();
    expect(readSessionKey(throwingStorage())).toBeNull();
    expect(() => saveSessionKey(throwingStorage(), KEY)).not.toThrow();
    expect(() => forgetKey(throwingStorage(), null)).not.toThrow();
  });

  it('ignores a stored session value that is not a plausible key', () => {
    expect(readSessionKey(memoryStorage({ 'stilindex.fal.session': 'has spaces in it' }))).toBeNull();
  });
});

describe('key shape', () => {
  it('rejects pasted junk', () => {
    for (const bad of ['', 'short', 'has space inside 1234', 'x'.repeat(201), 'line\nbreak1234567']) expect(FAL_KEY_PATTERN.test(bad)).toBe(false);
    expect(FAL_KEY_PATTERN.test(KEY)).toBe(true);
  });
});
