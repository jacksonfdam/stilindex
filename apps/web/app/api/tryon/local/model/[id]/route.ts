import { model3dRunManager, RUN_ID } from '@/lib/local-3d/runs';
import { jsonError } from '@/lib/server/http';

type Params = { params: Promise<{ id: string }> };

/** The state of a 3D build. Each request counts as the studio still watching it. */
export async function GET(_req: Request, { params }: Params): Promise<Response> {
  const { id } = await params;
  if (!RUN_ID.test(id)) return jsonError(400, 'invalid_input', 'Not a build id');
  const state = model3dRunManager().get(id);
  return state ? Response.json(state) : jsonError(404, 'not_found', 'No such build');
}

/** Stops a 3D build: Modly is asked to stop and the build's inputs are deleted. */
export async function DELETE(_req: Request, { params }: Params): Promise<Response> {
  const { id } = await params;
  if (!RUN_ID.test(id)) return jsonError(400, 'invalid_input', 'Not a build id');
  const manager = model3dRunManager();
  if (!manager.get(id)) return jsonError(404, 'not_found', 'No such build');
  manager.cancel(id);
  return new Response(null, { status: 204 });
}
