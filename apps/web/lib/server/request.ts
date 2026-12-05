import { connection } from 'next/server';
import { cache } from 'react';
import { getContext, type Context } from './context';

/**
 * One database read per request, shared by the header, sidebar, page and tray.
 *
 * Only the read is memoised, never the wait for a request below: while
 * Next.js prerenders a page's static shell, `connection()` returns a promise
 * that never settles, and a memoised copy of it would leave every component
 * of the real request waiting forever.
 */
const contextForRequest = cache((): Context => getContext());

/**
 * The context for a server component. The database driver is synchronous, so
 * without `connection()` Next.js would run the query while prerendering and
 * freeze its result into the page. Waiting for a request keeps every read live.
 * Callers must render inside a `<Suspense>` boundary.
 */
export async function loadContext(): Promise<Context> {
  await connection();
  return contextForRequest();
}
