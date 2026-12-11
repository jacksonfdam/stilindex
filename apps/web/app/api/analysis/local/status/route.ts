import { analysisStatus } from '@/lib/local-analysis/status';

/** Whether local photo analysis can run on this computer right now. */
export async function GET(): Promise<Response> {
  return Response.json(await analysisStatus());
}
