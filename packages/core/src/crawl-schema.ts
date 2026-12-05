import { z } from 'zod';
import { DepartmentSchema, PRODUCT_ID, StoreIdSchema } from './schema';

/** The browser backends a crawl can run on. */
export const RUNNER_IDS = ['agent-browser', 'obscura', 'cloudflare', 'browser-use'] as const;
export const RunnerIdSchema = z.enum(RUNNER_IDS);
export type RunnerId = z.infer<typeof RunnerIdSchema>;

/** How far into each category a crawl goes. */
export const CrawlDepthSchema = z.enum(['shallow', 'normal', 'deep']);
export type CrawlDepth = z.infer<typeof CrawlDepthSchema>;

/** Listing pages read per category at each depth. */
export const PAGES_PER_LISTING: Record<CrawlDepth, number> = { shallow: 1, normal: 3, deep: 8 };

/** A detail job reads the product pages of one look, which has at most five pieces. */
export const MAX_DETAIL_PRODUCTS = 5;

export const MAX_JOB_MESSAGE = 500;

const isoTimestamp = z.iso.datetime();
const count = z.number().int().nonnegative();

export const CrawlJobSchema = z.object({
  id: z.uuid(),
  /** `listing` crawls a store's category pages; `detail` reads the product pages of a look. */
  kind: z.enum(['listing', 'detail']),
  storeId: StoreIdSchema,
  department: DepartmentSchema,
  depth: CrawlDepthSchema,
  /** The products a detail job reads. Empty for a listing job. */
  productIds: z.array(z.string().regex(PRODUCT_ID)).max(MAX_DETAIL_PRODUCTS),
  /** `blocked`: the store refused. `failed`: something on our side went wrong. */
  status: z.enum(['queued', 'running', 'done', 'blocked', 'failed']),
  runner: RunnerIdSchema.nullable(),
  pagesDone: count,
  itemsFound: count,
  /** What happened, in words meant for the user. */
  message: z.string().max(MAX_JOB_MESSAGE),
  createdAt: isoTimestamp,
  startedAt: isoTimestamp.nullable(),
  finishedAt: isoTimestamp.nullable(),
  /**
   * While running, the time by which the worker must renew its claim. A job
   * whose lease has run out belongs to a worker that is gone. Older rows have none.
   */
  leaseUntil: isoTimestamp.nullable().default(null),
});
export type CrawlJob = z.infer<typeof CrawlJobSchema>;

export const RunnerStatusSchema = z.object({
  id: RunnerIdSchema,
  available: z.boolean(),
  /** When unavailable: what to do about it. */
  reason: z.string(),
  version: z.string().nullable(),
});
export type RunnerStatus = z.infer<typeof RunnerStatusSchema>;
