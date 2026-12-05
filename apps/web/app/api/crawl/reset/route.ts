import { cancelQueuedJobs, deleteCrawled, failStaleJobs, hasRunningJob } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { jsonError } from '@/lib/server/http';

/**
 * Deletes every crawled product, which brings back the bundled samples.
 * Crawls still waiting in the queue are cancelled; refused while one is running.
 */
export async function POST(req: Request): Promise<Response> {
  void new URL(req.url);
  const { db } = getContext();
  failStaleJobs(db);
  if (hasRunningJob(db)) {
    return jsonError(409, 'crawl_active', 'A crawl is running. Wait for it to finish before resetting.');
  }
  cancelQueuedJobs(db, 'Cancelled: the catalog was reset to samples.');
  deleteCrawled(db);
  return new Response(null, { status: 204 });
}
