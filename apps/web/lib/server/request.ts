import { connection } from 'next/server';
import { getContext, type Context } from './context';

/**
 * The context for a server component. The database driver is synchronous, so
 * without `connection()` Next.js would run the query while prerendering and
 * freeze its result into the page. Waiting for a request keeps every read live.
 * Callers must render inside a `<Suspense>` boundary.
 */
export async function loadContext(): Promise<Context> {
  await connection();
  return getContext();
}
