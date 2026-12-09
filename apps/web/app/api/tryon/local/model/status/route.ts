import { model3dRunManager } from '@/lib/local-3d/runs';
import { local3dStatus } from '@/lib/local-3d/status';

/** Whether a 3D model can be built on this computer, and if not, why and what to do. Read by the studio. */
export async function GET(req: Request): Promise<Response> {
  // Reading the request keeps this answer live: without it the framework may compute it once at build time.
  void new URL(req.url);
  // Creating the run manager deletes the inputs of builds a stopped server left behind.
  model3dRunManager();
  return Response.json(await local3dStatus());
}
