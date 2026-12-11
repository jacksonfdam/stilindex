import { getAnalysisRun } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { jsonError } from '@/lib/server/http';

/** The finished style report for one run. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const run = getAnalysisRun(getContext().db, id);
  if (!run) return jsonError(404, 'not_found', 'No analysis has this id');
  return Response.json(run.report);
}
