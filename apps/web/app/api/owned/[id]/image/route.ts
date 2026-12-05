import { getOwned } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { jsonError } from '@/lib/server/http';
import { readOwnedImage } from '@/lib/server/owned-files';

/** Serves an owned garment's photo with its real content type. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const item = getOwned(getContext().db, id);
  const image = item ? readOwnedImage(item) : null;
  if (!image) return jsonError(404, 'not_found', 'No photo for this item');

  return new Response(image.bytes as BodyInit, {
    headers: {
      'content-type': image.type,
      // The browser must not second-guess the type and run the file as something else.
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, max-age=3600',
    },
  });
}
