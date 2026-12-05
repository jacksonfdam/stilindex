import { createRouteHandler } from '@fal-ai/server-proxy/nextjs';
import { ALLOWED_ENDPOINTS } from '@/lib/tryon/endpoints';
import { FAL_KEY_PATTERN } from '@/lib/tryon/key-vault';
import { jsonError } from '@/lib/server/http';

/**
 * Forwards the studio's fal.ai calls with the user's own key.
 *
 * The key arrives from the browser in the Authorization header as
 * `Key <key>` and goes out in the same header. It is never stored or logged,
 * and this route never uses a key of its own: the package's default would
 * fall back to FAL_KEY from the environment, which is replaced here. Only the
 * four try-on endpoints (with their status polling) and storage uploads are
 * forwarded. The cross-site guard in proxy.ts runs before this route.
 */

const KEY_HEADER = /^Key (\S+)$/;

/** The Authorization header when it carries a plausible fal key, otherwise undefined. */
function userKeyHeader(value: string | null | undefined): string | undefined {
  const match = value ? KEY_HEADER.exec(value) : null;
  return match && FAL_KEY_PATTERN.test(match[1]!) ? value! : undefined;
}

const header = (behavior: { getHeader(name: string): string | string[] | null | undefined }): string | undefined => {
  const value = behavior.getHeader('authorization');
  return Array.isArray(value) ? undefined : (value ?? undefined);
};

const proxied = createRouteHandler({
  allowedEndpoints: ALLOWED_ENDPOINTS,
  allowUnauthorizedRequests: false,
  isAuthenticated: async (behavior) => userKeyHeader(header(behavior)) !== undefined,
  resolveFalAuth: async (behavior) => userKeyHeader(header(behavior)),
});

/** Refuses a request without a usable key before the package sees it, whatever its defaults become. */
function withUserKey(handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    if (!userKeyHeader(request.headers.get('authorization'))) {
      return jsonError(401, 'missing_key', 'Add your fal.ai key in the Try-on key drawer first.');
    }
    return handler(request);
  };
}

export const GET = withUserKey(proxied.GET as (request: Request) => Promise<Response>);
export const POST = withUserKey(proxied.POST as (request: Request) => Promise<Response>);
export const PUT = withUserKey(proxied.PUT as (request: Request) => Promise<Response>);
