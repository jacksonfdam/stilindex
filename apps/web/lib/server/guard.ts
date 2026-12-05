/**
 * Request checks for an app that listens on this machine only.
 *
 * Binding to 127.0.0.1 keeps other machines out, but not other websites:
 * any page open in the same browser can send requests to a local port. Two
 * checks close that door.
 *
 * - The Host header must name this machine. A DNS-rebinding attack points
 *   its own hostname at 127.0.0.1 to become "same origin"; its Host header
 *   still carries that hostname.
 * - A request that changes something must come from the app itself. Browsers
 *   say where a request came from in `Sec-Fetch-Site` and `Origin`. Local
 *   scripts and tools send neither and are allowed.
 */

export interface Refusal {
  status: number;
  code: 'forbidden_host' | 'cross_site';
  message: string;
}

const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i;

/** Methods that only read. Anything else can change data. */
const READ_ONLY = new Set(['GET', 'HEAD', 'OPTIONS']);

const CROSS_SITE: Refusal = {
  status: 403,
  code: 'cross_site',
  message: 'This request did not come from the STILINDEX app itself.',
};

/** Why a request must be refused, or null when it may proceed. */
export function refusalFor(request: { method: string; headers: Headers }): Refusal | null {
  const host = request.headers.get('host') ?? '';
  if (!LOCAL_HOST.test(host)) {
    return { status: 403, code: 'forbidden_host', message: 'STILINDEX only answers on this machine.' };
  }
  if (READ_ONLY.has(request.method.toUpperCase())) return null;

  const site = request.headers.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin' && site !== 'none') return CROSS_SITE;

  const origin = request.headers.get('origin');
  if (origin !== null) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      return CROSS_SITE;
    }
    if (originHost.toLowerCase() !== host.toLowerCase()) return CROSS_SITE;
  }
  return null;
}
