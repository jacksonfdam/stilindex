import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { OwnedItem } from '@stilindex/core';
import { resolveDataDir } from '@stilindex/db';

/** The largest photo accepted for an owned item. */
export const OWNED_MAX_BYTES = 8 * 1024 * 1024;

export type OwnedImageType = 'image/jpeg' | 'image/png' | 'image/webp';

const EXTENSION: Record<OwnedImageType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const OWNED_DIR = 'owned';

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length && signature.every((byte, i) => bytes[offset + i] === byte);

/**
 * Works out what a file really is from its first bytes. The name and the
 * type the browser declares are both under the uploader's control, so
 * neither is trusted.
 */
export function sniffImageType(bytes: Uint8Array): OwnedImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}

const ownedDir = (): string => resolve(resolveDataDir(), OWNED_DIR);

/** Writes a photo under a generated name and returns its path relative to the data directory. */
export function saveOwnedImage(bytes: Uint8Array, type: OwnedImageType): string {
  mkdirSync(ownedDir(), { recursive: true });
  const name = `${randomUUID()}.${EXTENSION[type]}`;
  writeFileSync(join(ownedDir(), name), bytes);
  return `${OWNED_DIR}/${name}`;
}

/**
 * The absolute path of an owned item's photo. Throws if the stored path
 * would leave the owned-photos directory, so a tampered database row cannot
 * be used to read or delete other files.
 */
export function ownedImagePath(item: Pick<OwnedItem, 'imagePath'>): string {
  const path = resolve(resolveDataDir(), item.imagePath);
  if (!path.startsWith(ownedDir() + sep)) throw new Error('Owned image path is outside the owned directory');
  return path;
}

/** The photo's bytes and real type, or null when the file is missing or is not an image. */
export function readOwnedImage(item: Pick<OwnedItem, 'imagePath'>): { bytes: Uint8Array; type: OwnedImageType } | null {
  try {
    const bytes = new Uint8Array(readFileSync(ownedImagePath(item)));
    const type = sniffImageType(bytes);
    return type ? { bytes, type } : null;
  } catch {
    return null;
  }
}

/** Removes an owned item's photo. A photo that is already gone is not an error. */
export function deleteOwnedImage(item: Pick<OwnedItem, 'imagePath'>): void {
  try {
    rmSync(ownedImagePath(item), { force: true });
  } catch {
    // A row pointing outside the owned directory has no file of ours to remove.
  }
}
