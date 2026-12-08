import { OWNED_ID, PRODUCT_ID } from '@stilindex/core';
import { getOwned, getProducts } from '@stilindex/db';
import { z } from 'zod';
import { fetchStoreImage } from '@/lib/local-tryon/fetch-image';
import { runManager, type RunPiece } from '@/lib/local-tryon/runs';
import { localTryOnStatus } from '@/lib/local-tryon/status';
import { getContext } from '@/lib/server/context';
import { jsonError, parseWith } from '@/lib/server/http';
import { readOwnedImage, sniffImageType } from '@/lib/server/owned-files';
import { REFUSAL_TEXT } from '@/lib/tryon/eligibility';
import { PHOTO_MAX_BYTES } from '@/lib/tryon/images';

/** Pieces are named by id only. Their pictures are found here, never taken from the request. */
const PiecesSchema = z
  .array(
    z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('product'), id: z.string().regex(PRODUCT_ID) }),
      z.object({ kind: z.literal('owned'), id: z.string().regex(OWNED_ID) }),
    ]),
  )
  .min(1, 'Choose at least one piece')
  .max(13, 'A look has at most 13 pieces');

/**
 * Starts a try-on on this computer: a multipart form with `photo` (the
 * photo the browser prepared) and `pieces` (JSON, ids only). Answers 202
 * with the run id, which the studio then polls.
 */
export async function POST(req: Request): Promise<Response> {
  const status = await localTryOnStatus();
  if (!status.usable) return jsonError(503, 'local_unavailable', status.message);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, 'invalid_input', 'Send the photo and the pieces as a form');
  }

  const photo = form.get('photo');
  if (!(photo instanceof File)) return jsonError(400, 'invalid_input', 'photo: Add a photo');
  if (photo.size > PHOTO_MAX_BYTES) return jsonError(400, 'invalid_input', 'photo: The photo is larger than 25 MB');
  const photoBytes = new Uint8Array(await photo.arrayBuffer());
  if (!sniffImageType(photoBytes)) return jsonError(400, 'invalid_input', 'photo: Choose a JPEG, PNG or WebP photo');

  let piecesJson: unknown;
  try {
    piecesJson = JSON.parse(String(form.get('pieces') ?? ''));
  } catch {
    return jsonError(400, 'invalid_input', 'pieces: Send the pieces as JSON');
  }
  const refs = parseWith(PiecesSchema, piecesJson);
  if (!refs.ok) return refs.response;

  const { db } = getContext();
  const products = new Map(getProducts(db, refs.data.filter((ref) => ref.kind === 'product').map((ref) => ref.id)).map((item) => [item.id, item]));
  const pieces: RunPiece[] = [];
  for (const ref of refs.data) {
    if (ref.kind === 'product') {
      const product = products.get(ref.id);
      if (!product) return jsonError(404, 'not_found', `No product ${ref.id}`);
      if (product.source === 'sample') return jsonError(400, 'invalid_input', REFUSAL_TEXT.sample);
      pieces.push({ category: product.category, title: product.title, load: async () => (await fetchStoreImage(product.imageUrl)).bytes });
    } else {
      const owned = getOwned(db, ref.id);
      if (!owned) return jsonError(404, 'not_found', `No owned item ${ref.id}`);
      pieces.push({
        category: owned.category,
        title: owned.title,
        load: async () => {
          const image = readOwnedImage(owned);
          if (!image) throw new Error('missing photo');
          return image.bytes;
        },
      });
    }
  }

  const started = runManager().start({ photo: photoBytes, pieces });
  if ('busy' in started) return jsonError(409, 'busy', 'Another try-on is running on this computer.');
  return Response.json({ id: started.id }, { status: 202 });
}
