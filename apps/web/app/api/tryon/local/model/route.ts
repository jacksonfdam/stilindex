import { readFileSync } from 'node:fs';
import { PRODUCT_ID } from '@stilindex/core';
import { z } from 'zod';
import { type GarmentPart, segmentForCategory } from '@/lib/local-3d/segment';
import { model3dRunManager } from '@/lib/local-3d/runs';
import { local3dStatus } from '@/lib/local-3d/status';
import { fetchStoreImage } from '@/lib/local-tryon/fetch-image';
import { RUN_ID as LOOK_RUN_ID, runManager } from '@/lib/local-tryon/runs';
import { loadContext } from '@/lib/server/request';
import { jsonError, parseBody } from '@/lib/server/http';
import { sniffImageType } from '@/lib/server/owned-files';

/**
 * Two ways to start a build. `imageUrl` builds from a finished look (the dressed
 * photo). `pieceId` builds the garment alone: the server reads the product's own
 * picture from the catalog and isolates the garment from it.
 */
const BodySchema = z.union([
  z.object({ imageUrl: z.string().min(1) }),
  z.object({ pieceId: z.string().regex(PRODUCT_ID) }),
]);

/** The product's own picture, plus which garment band to isolate from it (none for footwear/accessories). */
async function readPiece(pieceId: string): Promise<BuildSource> {
  const ctx = await loadContext();
  const product = ctx.catalog.find((item) => item.id === pieceId);
  if (!product) return { error: jsonError(404, 'not_found', 'pieceId: no such product in the catalogue') };
  try {
    const { bytes } = await fetchStoreImage(product.imageUrl);
    return { bytes, segment: segmentForCategory(product.category) };
  } catch {
    return { error: jsonError(502, 'fetch_failed', 'The product picture could not be downloaded.') };
  }
}

/** This app's own local-look image: `/api/tryon/local/runs/<id>/image`. */
const LOCAL_LOOK = /^\/api\/tryon\/local\/runs\/([0-9a-f-]{36})\/image$/;

/** fal.ai's hosts, the only outside place a look image may be fetched from. */
function isFalHost(host: string): boolean {
  return (
    host === 'fal.media' ||
    host.endsWith('.fal.media') ||
    host === 'fal.run' ||
    host.endsWith('.fal.run') ||
    host.endsWith('.fal.ai')
  );
}

/** A build source: the image bytes, and the garment band to isolate (never set for a dressed look). */
type BuildSource = { bytes: Uint8Array; segment?: GarmentPart } | { error: Response };

async function readLook(imageUrl: string): Promise<BuildSource> {
  const local = LOCAL_LOOK.exec(imageUrl);
  if (local) {
    const id = local[1] as string;
    if (!LOOK_RUN_ID.test(id)) return { error: jsonError(400, 'invalid_input', 'imageUrl: not a look on this computer') };
    const path = runManager().imagePath(id);
    if (!path) return { error: jsonError(400, 'invalid_input', 'imageUrl: the look is gone; dress the look again') };
    const bytes = new Uint8Array(readFileSync(path));
    if (!sniffImageType(bytes)) return { error: jsonError(400, 'invalid_input', 'imageUrl: the look is not a picture') };
    return { bytes };
  }

  let parsed: URL;
  try {
    parsed = new URL(imageUrl);
  } catch {
    return { error: jsonError(400, 'invalid_input', 'imageUrl: not a valid address') };
  }
  if (parsed.protocol !== 'https:' || !isFalHost(parsed.hostname)) {
    return { error: jsonError(400, 'invalid_input', 'imageUrl: only the look on this computer or a fal.ai image is allowed') };
  }
  try {
    const { bytes } = await fetchStoreImage(parsed.href);
    return { bytes };
  } catch {
    return { error: jsonError(502, 'fetch_failed', 'The look image could not be downloaded.') };
  }
}

/**
 * Starts a 3D build on this computer from the finished look image. Answers 202
 * with the build id, which the studio then polls.
 */
export async function POST(req: Request): Promise<Response> {
  const status = await local3dStatus();
  if (!status.usable) return jsonError(503, 'local_unavailable', status.message);

  const body = await parseBody(req, BodySchema);
  if (!body.ok) return body.response;

  const source = 'pieceId' in body.data ? await readPiece(body.data.pieceId) : await readLook(body.data.imageUrl);
  if ('error' in source) return source.error;

  const started = model3dRunManager().start({ image: source.bytes, segment: source.segment });
  if ('busy' in started) return jsonError(409, 'busy', 'Another 3D build is running on this computer.');
  return Response.json({ id: started.id }, { status: 202 });
}
