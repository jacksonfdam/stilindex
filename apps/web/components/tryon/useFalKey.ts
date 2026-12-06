'use client';

import { useSyncExternalStore } from 'react';
import {
  FAL_KEY_PATTERN,
  VAULT_KEY,
  VaultError,
  decryptKey,
  encryptKey,
  forgetKey,
  readSessionKey,
  readVault,
  saveSessionKey,
  saveVault,
} from '@/lib/tryon/key-vault';

/**
 * - `none`: no key anywhere.
 * - `session`: a key for this tab only.
 * - `locked`: a remembered key, waiting for its passphrase.
 * - `unlocked`: a remembered key, unlocked for this tab.
 * - `corrupt`: something unreadable is stored where the remembered key should be.
 */
export type FalKeyState = 'none' | 'session' | 'locked' | 'unlocked' | 'corrupt';

interface Snapshot {
  state: FalKeyState;
  /** The usable key, or null. Never rendered. */
  key: string | null;
}

const EMPTY: Snapshot = { state: 'none', key: null };

const storage = (kind: 'sessionStorage' | 'localStorage'): Storage | null => {
  if (typeof window === 'undefined') return null;
  try {
    return window[kind];
  } catch {
    return null;
  }
};

// When the browser blocks session storage, the key is held here instead: it lasts until the tab reloads.
let memoryKey: string | null = null;

/** Keeps the key for this tab: in session storage when it accepts it, else in memory. */
function keepForTab(key: string): 'stored' | 'memory' {
  const session = storage('sessionStorage');
  saveSessionKey(session, key);
  if (readSessionKey(session) === key) {
    memoryKey = null;
    return 'stored';
  }
  memoryKey = key;
  return 'memory';
}

function computeSnapshot(): Snapshot {
  const key = readSessionKey(storage('sessionStorage')) ?? memoryKey;
  const vault = readVault(storage('localStorage'));
  if (key) return { state: vault && vault !== 'corrupt' ? 'unlocked' : 'session', key };
  if (vault === 'corrupt') return { state: 'corrupt', key: null };
  return { state: vault ? 'locked' : 'none', key: null };
}

const listeners = new Set<() => void>();
let snapshot: Snapshot | null = null;

const emit = (): void => {
  snapshot = computeSnapshot();
  listeners.forEach((listener) => listener());
};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === VAULT_KEY || event.key === null) emit();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

const getSnapshot = (): Snapshot => (snapshot ??= computeSnapshot());
const getServerSnapshot = (): Snapshot => EMPTY;

/** The key the fal client sends with each request. Read at call time, never stored elsewhere. */
export const currentFalKey = (): string | null => getSnapshot().key;

/** Where a saved key ended up: for this tab (in storage, or only in memory) and on this device. */
export interface SaveOutcome {
  tab: 'stored' | 'memory';
  device: 'saved' | 'not-saved' | 'none';
}

export async function saveFalKey(key: string, remember: { passphrase: string } | null): Promise<SaveOutcome> {
  const trimmed = key.trim();
  if (!FAL_KEY_PATTERN.test(trimmed)) throw new Error('That does not look like a fal.ai key.');
  const local = storage('localStorage');
  let device: SaveOutcome['device'] = 'none';
  if (remember) {
    saveVault(local, await encryptKey(trimmed, remember.passphrase));
    const stored = readVault(local);
    device = stored && stored !== 'corrupt' ? 'saved' : 'not-saved';
  } else {
    forgetKey(null, local);
  }
  const tab = keepForTab(trimmed);
  emit();
  return { tab, device };
}

export async function unlockFalKey(passphrase: string): Promise<'ok' | 'wrong-passphrase' | 'corrupt'> {
  const vault = readVault(storage('localStorage'));
  if (vault === null || vault === 'corrupt') return 'corrupt';
  try {
    keepForTab(await decryptKey(vault, passphrase));
    emit();
    return 'ok';
  } catch (error) {
    return error instanceof VaultError ? error.code : 'corrupt';
  }
}

export function forgetFalKey(): void {
  memoryKey = null;
  forgetKey(storage('sessionStorage'), storage('localStorage'));
  emit();
}

/** The fal key's state for this tab, kept in step with storage. */
export function useFalKey(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
