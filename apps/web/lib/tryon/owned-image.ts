import { TryOnError, type ImageRef } from './provider';

interface OwnedImageDeps {
  fetcher?: (url: string) => Promise<Response>;
  reencode: (blob: Blob) => Promise<Blob>;
}

/**
 * The photo of a piece the user owns, fetched from this app and prepared like
 * the person photo. Any failure names the piece, so it is never mistaken for
 * a problem with the user's own photo.
 */
export async function loadOwnedImage(piece: { id: string; title: string }, { fetcher = fetch, reencode }: OwnedImageDeps): Promise<ImageRef> {
  const failed = () =>
    new TryOnError('upload', 'unreachable-image', `The photo of ${piece.title}, a piece you own, could not be read. Add its photo again.`, piece.title);
  let blob: Blob;
  try {
    const response = await fetcher(`/api/owned/${encodeURIComponent(piece.id)}/image`);
    if (!response.ok) throw failed();
    blob = await response.blob();
  } catch {
    throw failed();
  }
  try {
    return { kind: 'blob', blob: await reencode(blob), name: 'owned.jpg' };
  } catch {
    throw failed();
  }
}
