import { readFileSync } from 'node:fs';
import { model3dRunManager, RUN_ID } from '@/lib/local-3d/runs';
import { jsonError } from '@/lib/server/http';

/** The finished 3D model of a build, served from this computer. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!RUN_ID.test(id)) return jsonError(400, 'invalid_input', 'Not a build id');
  const path = model3dRunManager().glbPath(id);
  if (!path) return jsonError(404, 'not_found', 'No 3D model for this build');
  return new Response(new Uint8Array(readFileSync(path)), {
    headers: { 'content-type': 'model/gltf-binary', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' },
  });
}
