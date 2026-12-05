import { deleteCrawled, failStaleJobs, hasActiveJob } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { jsonError } from '@/lib/server/http';

/** Deletes every crawled product, which brings back the bundled samples. Refused while a crawl is active. */
export async function POST(req: Request): Promise<Response> {
  void new URL(req.url);
  const { db } = getContext();
  failStaleJobs(db);
  if (hasActiveJob(db)) {
    return jsonError(409, 'crawl_active', 'A crawl is running. Wait for it to finish before resetting.');
  }
  deleteCrawled(db);
  return new Response(null, { status: 204 });
}
