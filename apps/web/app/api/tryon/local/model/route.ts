import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { model3dRunManager } from '@/lib/local-3d/runs';
import { local3dStatus } from '@/lib/local-3d/status';
import { fetchStoreImage } from '@/lib/local-tryon/fetch-image';
import { RUN_ID as LOOK_RUN_ID, runManager } from '@/lib/local-tryon/runs';
import { jsonError, parseBody } from '@/lib/server/http';
import { sniffImageType } from '@/lib/server/owned-files';

/** The look image is named by URL; its bytes are fetched on the server, never posted from the browser. */
const BodySchema = z.object({ imageUrl: z.string().min(1) });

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

type Look = { bytes: Uint8Array } | { error: Response };

async function readLook(imageUrl: string): Promise<Look> {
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

  const look = await readLook(body.data.imageUrl);
  if ('error' in look) return look.error;

  const started = model3dRunManager().start({ image: look.bytes });
  if ('busy' in started) return jsonError(409, 'busy', 'Another 3D build is running on this computer.');
  return Response.json({ id: started.id }, { status: 202 });
}
