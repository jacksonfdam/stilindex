import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, vi } from 'vitest';

/** Points the app at a fresh, empty data directory for the current test file. */
export function withTempDataDir(): void {
  beforeAll(() => {
    vi.stubEnv('STILINDEX_DATA_DIR', mkdtempSync(join(tmpdir(), 'stilindex-web-')));
  });
}

/** A JSON request for calling a route handler directly. */
export function jsonRequest(method: string, body?: unknown, url = 'http://127.0.0.1/api'): Request {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** The second argument Next.js passes to a dynamic route handler. */
export const routeParams = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
