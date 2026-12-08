import { readFileSync } from 'node:fs';
import { RUN_ID, runManager } from '@/lib/local-tryon/runs';
import { jsonError } from '@/lib/server/http';

/** The finished image of a run. It shows the user, so nothing may cache it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!RUN_ID.test(id)) return jsonError(400, 'invalid_input', 'Not a run id');
  const path = runManager().imagePath(id);
  if (!path) return jsonError(404, 'not_found', 'No image for this run');
  return new Response(new Uint8Array(readFileSync(path)), {
    headers: { 'content-type': 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' },
  });
}
