import { describe, expect, it } from 'vitest';
import { PHOTO_MAX_BYTES, checkPhoto, fitWithin } from './images';

describe('checkPhoto', () => {
  it('accepts JPEG, PNG and WebP within the size limit', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) expect(checkPhoto({ type, size: 2_000_000 })).toEqual({ ok: true });
  });

  it.each([
    ['image/heic', 'HEIC'],
    ['image/heif', 'HEIC'],
    ['application/pdf', 'JPEG, PNG or WebP'],
    ['', 'JPEG, PNG or WebP'],
  ])('rejects %s with a message mentioning %s', (type, words) => {
    const result = checkPhoto({ type, size: 1000 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain(words);
  });

  it('rejects an empty file and one over the limit', () => {
    expect(checkPhoto({ type: 'image/jpeg', size: 0 }).ok).toBe(false);
    const big = checkPhoto({ type: 'image/jpeg', size: PHOTO_MAX_BYTES + 1 });
    expect(big.ok).toBe(false);
    if (!big.ok) expect(big.message).toContain('25 MB');
  });
});

describe('fitWithin', () => {
  it.each([
    [4000, 3000, { width: 2048, height: 1536 }],
    [3000, 4000, { width: 1536, height: 2048 }],
    [800, 600, { width: 800, height: 600 }],
    [10000, 10, { width: 2048, height: 2 }],
    [1, 1, { width: 1, height: 1 }],
    [10, 100000, { width: 1, height: 2048 }],
  ])('fits %ix%i', (width, height, expected) => {
    expect(fitWithin(width, height, 2048)).toEqual(expected);
  });
});
