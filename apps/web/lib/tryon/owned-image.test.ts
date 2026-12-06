import { describe, expect, it } from 'vitest';
import { loadOwnedImage } from './owned-image';

const piece = { id: 'own-1', title: 'My grey boots' };
const reencode = async (blob: Blob) => new Blob([blob], { type: 'image/jpeg' });

describe('loadOwnedImage', () => {
  it('returns the re-encoded photo of an owned piece', async () => {
    const fetcher = async (url: string) => {
      expect(url).toBe('/api/owned/own-1/image');
      return new Response(new Blob(['png']), { status: 200 });
    };
    await expect(loadOwnedImage(piece, { fetcher, reencode })).resolves.toMatchObject({ kind: 'blob', name: 'owned.jpg' });
  });

  it('names the piece when its photo is gone', async () => {
    const fetcher = async () => new Response('not found', { status: 404 });
    await expect(loadOwnedImage(piece, { fetcher, reencode })).rejects.toMatchObject({
      step: 'upload',
      pieceTitle: 'My grey boots',
      message: expect.stringContaining('My grey boots'),
    });
  });

  it('names the piece when its photo cannot be decoded, instead of blaming the user photo', async () => {
    const fetcher = async () => new Response(new Blob(['junk']), { status: 200 });
    const broken = async () => {
      throw new Error('This photo could not be read.');
    };
    await expect(loadOwnedImage(piece, { fetcher, reencode: broken })).rejects.toMatchObject({
      pieceTitle: 'My grey boots',
      message: expect.stringContaining('My grey boots'),
    });
  });

  it('names the piece when the request fails', async () => {
    const fetcher = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(loadOwnedImage(piece, { fetcher, reencode })).rejects.toMatchObject({ pieceTitle: 'My grey boots' });
  });
});
