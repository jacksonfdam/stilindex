import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { sniffImageType, type OwnedImageType } from '@/lib/server/owned-files';

/**
 * Downloads a product's picture for local try-on. The address comes from a
 * crawled page, so it is handled like untrusted input: https only, at most
 * three redirects, never an address on this machine or its network (checked
 * when connecting, so a second DNS answer cannot differ), an image by its
 * first bytes, and a size and time limit. It does not pretend to be a browser.
 */

export type ImageFetchErrorCode = 'not-https' | 'private-address' | 'too-many-redirects' | 'too-large' | 'not-image' | 'http' | 'timeout';

export class ImageFetchError extends Error {
  constructor(
    readonly code: ImageFetchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ImageFetchError';
  }
}

export interface GetResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: AsyncIterable<Buffer | Uint8Array> & { destroy?: () => void };
}

export type Get = (url: string, options: { headers: Record<string, string>; lookup: LookupFunction; signal: AbortSignal }) => Promise<GetResponse>;

const MAX_REDIRECTS = 3;
const DEFAULT_MAX_BYTES = 15 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30_000;
// AVIF is left out on purpose: `sniffImageType` reads only JPEG, PNG and WebP, so a
// content-negotiating CDN (imgix, for one) must not answer with AVIF, which would then be
// refused as `not-image`. WebP is the smallest format we can still decode.
const HEADERS = { 'user-agent': 'STILINDEX (local try-on)', accept: 'image/webp,image/png,image/jpeg,image/*' };

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv6');
}

/** Whether an address is on the public internet, not this machine, its network or a reserved range. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  // IPv4 written as IPv6 (::ffff:…). Node's BlockList matches every IPv4 address against such a
  // rule, so these are refused here instead: a store's DNS has no reason to answer with one.
  if (family === 6 && /^::ffff:/i.test(address)) return false;
  return !blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

/** A DNS lookup that fails any host with an address off the public internet. */
export function guardedLookup(lookup: typeof dnsLookup = dnsLookup): LookupFunction {
  return (hostname, options, callback) => {
    lookup(hostname, { ...(options as LookupOptions), all: true }, (error, addresses) => {
      if (error) return callback(error, '', 0);
      const list = addresses as unknown as LookupAddress[];
      if (list.length === 0 || list.some((entry) => !isPublicAddress(entry.address))) {
        const refusal = new ImageFetchError('private-address', `${hostname} points to an address on this machine or its network.`);
        return callback(refusal as unknown as NodeJS.ErrnoException, '', 0);
      }
      if ((options as LookupOptions).all) return callback(null, list);
      callback(null, list[0]!.address, list[0]!.family);
    });
  };
}

const httpsGet: Get = (url, { headers, lookup, signal }) =>
  new Promise((resolve, reject) => {
    const outgoing = request(url, { headers, lookup, signal }, (response) =>
      resolve({ status: response.statusCode ?? 0, headers: response.headers, body: response }),
    );
    outgoing.once('error', reject);
    outgoing.end();
  });

const header = (headers: GetResponse['headers'], name: string): string | undefined => {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
};

export async function fetchStoreImage(
  url: string,
  deps: { get?: Get; lookup?: LookupFunction; timeoutMs?: number; maxBytes?: number } = {},
): Promise<{ bytes: Uint8Array; type: OwnedImageType }> {
  const get = deps.get ?? httpsGet;
  const lookup = deps.lookup ?? guardedLookup();
  const maxBytes = deps.maxBytes ?? DEFAULT_MAX_BYTES;
  const signal = AbortSignal.timeout(deps.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    let current = url;
    for (let hop = 0; ; hop++) {
      let parsed: URL;
      try {
        parsed = new URL(current);
      } catch {
        throw new ImageFetchError('http', 'The picture address is not valid.');
      }
      if (parsed.protocol !== 'https:') throw new ImageFetchError('not-https', 'Only https picture addresses are downloaded.');
      // An address written as an IP never goes through the lookup when connecting, so it is checked here.
      const literal = parsed.hostname.replace(/^\[|\]$/g, '');
      if (isIP(literal) !== 0 && !isPublicAddress(literal)) {
        throw new ImageFetchError('private-address', 'The picture address points to this machine or its network.');
      }

      const response = await get(parsed.href, { headers: HEADERS, lookup, signal });
      const location = header(response.headers, 'location');
      if (response.status >= 300 && response.status < 400 && location) {
        response.body.destroy?.();
        if (hop >= MAX_REDIRECTS) throw new ImageFetchError('too-many-redirects', 'The picture address redirected too many times.');
        current = new URL(location, parsed).href;
        continue;
      }
      if (response.status !== 200) {
        response.body.destroy?.();
        throw new ImageFetchError('http', `The store answered ${response.status}.`);
      }
      if (Number(header(response.headers, 'content-length') ?? 0) > maxBytes) {
        response.body.destroy?.();
        throw new ImageFetchError('too-large', 'The picture is larger than 15 MB.');
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      for await (const chunk of response.body) {
        total += chunk.length;
        if (total > maxBytes) {
          response.body.destroy?.();
          throw new ImageFetchError('too-large', 'The picture is larger than 15 MB.');
        }
        chunks.push(chunk);
      }
      const bytes = new Uint8Array(Buffer.concat(chunks));
      const type = sniffImageType(bytes);
      if (!type) throw new ImageFetchError('not-image', 'The store sent something that is not a JPEG, PNG or WebP picture.');
      return { bytes, type };
    }
  } catch (error) {
    if (error instanceof ImageFetchError) throw error;
    if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
      throw new ImageFetchError('timeout', 'The store took too long to send the picture.');
    }
    throw new ImageFetchError('http', `The store could not be reached: ${error instanceof Error ? error.message : String(error)}`);
  }
}
