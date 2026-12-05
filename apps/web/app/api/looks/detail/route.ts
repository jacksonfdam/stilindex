import { PRODUCT_ID, STORE_IDS, type CrawlJob, type ProductItem, type StoreId } from '@stilindex/core';
import { enqueueJob } from '@stilindex/db';
import { z } from 'zod';
import { MAX_PIECES, PIECE_ID } from '@/lib/pieces';
import { getContext } from '@/lib/server/context';
import { jsonError, parseBody } from '@/lib/server/http';

const DetailRequestSchema = z.object({ pieceIds: z.array(z.string().regex(PIECE_ID)).max(MAX_PIECES) });

/**
 * Asks the worker to read the product pages of a look's pieces for sizes and
 * stock: one small job per store. Listing pages do not carry that
 * information, and it is only fetched when the user asks for it.
 */
export async function POST(req: Request): Promise<Response> {
  const body = await parseBody(req, DetailRequestSchema);
  if (!body.ok) return body.response;

  const { db, mode, catalog, profile } = getContext();
  if (mode === 'sample') {
    return jsonError(409, 'sample_mode', 'Sizes and stock can be checked once a store has been crawled.');
  }

  const wanted = new Set(body.data.pieceIds.filter((id) => PRODUCT_ID.test(id)));
  const products = catalog.filter((product) => wanted.has(product.id));
  const byStore = new Map<StoreId, ProductItem[]>();
  for (const product of products) byStore.set(product.storeId, [...(byStore.get(product.storeId) ?? []), product]);

  const jobs: CrawlJob[] = [];
  for (const storeId of STORE_IDS) {
    const group = byStore.get(storeId);
    if (!group) continue;
    jobs.push(
      enqueueJob(db, {
        kind: 'detail',
        storeId,
        department: profile.department,
        depth: 'shallow',
        productIds: group.map((product) => product.id),
      }).job,
    );
  }
  jobs.sort((a, b) => a.storeId.localeCompare(b.storeId));
  return Response.json({ jobs, skipped: body.data.pieceIds.length - products.length }, { status: 202 });
}
