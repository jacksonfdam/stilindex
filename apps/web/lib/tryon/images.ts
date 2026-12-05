/** Photo checks and preparation before anything is sent to the try-on service. */

export const PHOTO_MAX_BYTES = 25 * 1024 * 1024;
export const PHOTO_MAX_SIDE = 2048;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type PhotoCheck = { ok: true } | { ok: false; message: string };

/** Rejects files the browser cannot be trusted to decode, before reading them. */
export function checkPhoto(file: { type: string; size: number }): PhotoCheck {
  if (file.type === 'image/heic' || file.type === 'image/heif') {
    return { ok: false, message: 'This photo is in HEIC format, which browsers cannot read. Export it as JPEG first.' };
  }
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, message: 'Choose a JPEG, PNG or WebP photo.' };
  }
  if (file.size === 0) return { ok: false, message: 'This file is empty.' };
  if (file.size > PHOTO_MAX_BYTES) return { ok: false, message: 'This photo is larger than 25 MB. Choose a smaller one.' };
  return { ok: true };
}

/** Scales a size down to fit within `maxSide`, keeping the aspect ratio. Never enlarges. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Redraws a photo onto a canvas and saves it as JPEG. Drawing keeps only the
 * pixels, so location, camera and other metadata are gone, and the long side
 * is capped. Browser only.
 */
export async function reencodePhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This photo could not be read.');
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height, PHOTO_MAX_SIDE);
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no canvas');
      context.drawImage(bitmap, 0, 0, width, height);
      return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no canvas');
    context.drawImage(bitmap, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode failed'))), 'image/jpeg', 0.9),
    );
  } catch {
    throw new Error('This photo could not be prepared.');
  } finally {
    bitmap.close();
  }
}
