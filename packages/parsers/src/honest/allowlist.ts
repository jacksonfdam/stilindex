import { STORES, type StoreId } from '@stilindex/core';

/**
 * The only gate through which a crawl may request, or keep, a URL.
 * Returns the parsed URL, or throws when it is not plain https on one of the
 * store's own hosts. This keeps a link found on a page from steering the
 * crawler somewhere else: another site, this machine, a file.
 */
export function assertAllowedUrl(storeId: StoreId, url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Not a valid URL: ${url.slice(0, 120)}`);
  }
  if (parsed.protocol !== 'https:') throw new Error(`Only https is allowed, got ${parsed.protocol}`);
  if (parsed.username !== '' || parsed.password !== '') throw new Error('URLs with credentials are not allowed');
  if (parsed.port !== '') throw new Error('Only the default https port is allowed');
  if (!STORES[storeId].hosts.includes(parsed.hostname.toLowerCase())) {
    throw new Error(`${parsed.hostname} is not a ${STORES[storeId].name} host`);
  }
  return parsed;
}

/** True when `assertAllowedUrl` would accept the URL. */
export function isAllowedUrl(storeId: StoreId, url: string): boolean {
  try {
    assertAllowedUrl(storeId, url);
    return true;
  } catch {
    return false;
  }
}
