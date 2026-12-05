/**
 * Where the user's fal.ai key lives in the browser.
 *
 * By default only in this tab's session storage, gone when the tab closes.
 * "Remember on this device" stores it encrypted in local storage, with a key
 * derived from a passphrase the user types; the plain key is never written
 * to local storage.
 */

export type KeyStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const SESSION_KEY = 'stilindex.fal.session';
export const VAULT_KEY = 'stilindex.fal.vault';

/**
 * A loose shape check. fal.ai does not document its key format, so this only
 * catches pasted junk: 10 to 200 visible characters, no whitespace.
 */
export const FAL_KEY_PATTERN = /^[\x21-\x7e]{10,200}$/;

const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface StoredVault {
  v: 1;
  salt: string;
  iv: string;
  ciphertext: string;
}

export class VaultError extends Error {
  constructor(
    readonly code: 'wrong-passphrase' | 'corrupt',
    message: string,
  ) {
    super(message);
    this.name = 'VaultError';
  }
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Encrypts the key with a passphrase. A fresh salt and IV are drawn every time. */
export async function encryptKey(key: string, passphrase: string): Promise<StoredVault> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(passphrase, salt), new TextEncoder().encode(key));
  return { v: 1, salt: toBase64Url(salt), iv: toBase64Url(iv), ciphertext: toBase64Url(new Uint8Array(cipher)) };
}

function isVault(value: unknown): value is StoredVault {
  if (typeof value !== 'object' || value === null) return false;
  const vault = value as Record<string, unknown>;
  return (
    vault.v === 1 &&
    [vault.salt, vault.iv, vault.ciphertext].every((field) => typeof field === 'string' && BASE64URL.test(field))
  );
}

/**
 * Decrypts a stored vault. A wrong passphrase and a tampered ciphertext look
 * the same to AES-GCM, so both are reported as a wrong passphrase; a value
 * that is not a vault at all is reported as corrupt.
 */
export async function decryptKey(vault: unknown, passphrase: string): Promise<string> {
  if (!isVault(vault)) throw new VaultError('corrupt', 'The saved key could not be read. Enter it again.');
  let salt: Uint8Array<ArrayBuffer>;
  let iv: Uint8Array<ArrayBuffer>;
  let ciphertext: Uint8Array<ArrayBuffer>;
  try {
    salt = fromBase64Url(vault.salt);
    iv = fromBase64Url(vault.iv);
    ciphertext = fromBase64Url(vault.ciphertext);
  } catch {
    throw new VaultError('corrupt', 'The saved key could not be read. Enter it again.');
  }
  if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES) {
    throw new VaultError('corrupt', 'The saved key could not be read. Enter it again.');
  }

  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await deriveKey(passphrase, salt), ciphertext);
  } catch {
    throw new VaultError('wrong-passphrase', 'That passphrase does not unlock the saved key.');
  }
  const key = new TextDecoder().decode(plain);
  if (!FAL_KEY_PATTERN.test(key)) throw new VaultError('corrupt', 'The saved key could not be read. Enter it again.');
  return key;
}

function read(storage: KeyStorage | null, name: string): string | null {
  try {
    return storage?.getItem(name) ?? null;
  } catch {
    return null;
  }
}

function write(storage: KeyStorage | null, name: string, value: string | null): void {
  try {
    if (value === null) storage?.removeItem(name);
    else storage?.setItem(name, value);
  } catch {
    // Blocked storage: the key simply is not kept.
  }
}

export function saveSessionKey(storage: KeyStorage | null, key: string): void {
  write(storage, SESSION_KEY, key);
}

export function readSessionKey(storage: KeyStorage | null): string | null {
  const key = read(storage, SESSION_KEY);
  return key !== null && FAL_KEY_PATTERN.test(key) ? key : null;
}

export function saveVault(storage: KeyStorage | null, vault: StoredVault): void {
  write(storage, VAULT_KEY, JSON.stringify(vault));
}

/** The stored vault, `'corrupt'` when something unreadable is stored, or null when nothing is. */
export function readVault(storage: KeyStorage | null): StoredVault | 'corrupt' | null {
  const raw = read(storage, VAULT_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isVault(parsed) ? parsed : 'corrupt';
  } catch {
    return 'corrupt';
  }
}

/** Removes the key from this tab and from this device. */
export function forgetKey(session: KeyStorage | null, local: KeyStorage | null): void {
  write(session, SESSION_KEY, null);
  write(local, VAULT_KEY, null);
}
