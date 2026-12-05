import { CrawlDepthSchema, StoreIdSchema } from '@stilindex/core';
import { enqueueJob, failStaleJobs } from '@stilindex/db';
import { z } from 'zod';
import { getContext } from '@/lib/server/context';
import { crawlStatus } from '@/lib/server/crawl';
import { parseBody } from '@/lib/server/http';

const CrawlRequestSchema = z.object({ storeId: StoreIdSchema, depth: CrawlDepthSchema });

/** The state of the worker, the backends and every store's crawl. Polled by the Stores page. */
export async function GET(req: Request): Promise<Response> {
  // Reading the request keeps this answer live: without it the framework may compute it once at build time.
  void new URL(req.url);
  const ctx = getContext();
  // A job whose worker died would otherwise show as running for ever.
  failStaleJobs(ctx.db);
  return Response.json(crawlStatus(ctx));
}

/**
 * Asks for a crawl of one store. The job waits in the queue for the worker;
 * asking again while one is waiting or running returns that same job.
 */
export async function POST(req: Request): Promise<Response> {
  const body = await parseBody(req, CrawlRequestSchema);
  if (!body.ok) return body.response;

  const { db, profile } = getContext();
  const result = enqueueJob(db, { kind: 'listing', storeId: body.data.storeId, department: profile.department, depth: body.data.depth });
  return Response.json(result, { status: 202 });
}
