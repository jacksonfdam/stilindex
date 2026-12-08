import { runManager } from '@/lib/local-tryon/runs';
import { localTryOnStatus } from '@/lib/local-tryon/status';

/** Whether try-on can run on this computer, and if not, why and what to do. Read by the studio. */
export async function GET(req: Request): Promise<Response> {
  // Reading the request keeps this answer live: without it the framework may compute it once at build time.
  void new URL(req.url);
  // Creating the run manager deletes the inputs (the person photo first) of runs a stopped server left
  // behind. The studio asks for this status whenever it opens, so they go then, not at the next run.
  runManager();
  return Response.json(await localTryOnStatus());
}
