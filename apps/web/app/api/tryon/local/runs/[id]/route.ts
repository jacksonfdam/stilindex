import { RUN_ID, runManager } from '@/lib/local-tryon/runs';
import { jsonError } from '@/lib/server/http';

type Params = { params: Promise<{ id: string }> };

/** The state of a run. Each request counts as the studio still watching it. */
export async function GET(_req: Request, { params }: Params): Promise<Response> {
  const { id } = await params;
  if (!RUN_ID.test(id)) return jsonError(400, 'invalid_input', 'Not a run id');
  const state = runManager().get(id);
  return state ? Response.json(state) : jsonError(404, 'not_found', 'No such run');
}

/** Stops a run: sd-cli is killed and the run's inputs are deleted. */
export async function DELETE(_req: Request, { params }: Params): Promise<Response> {
  const { id } = await params;
  if (!RUN_ID.test(id)) return jsonError(400, 'invalid_input', 'Not a run id');
  const manager = runManager();
  if (!manager.get(id)) return jsonError(404, 'not_found', 'No such run');
  manager.cancel(id);
  return new Response(null, { status: 204 });
}
