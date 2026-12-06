import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refusalFor } from '@/lib/server/guard';
import { GET, POST, PUT } from './route';

interface Sent {
  url: string;
  method: string;
  headers: Record<string, string>;
}

let sent: Sent[];
beforeEach(() => {
  sent = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), method: String(init.method), headers: Object.fromEntries(new Headers(init.headers).entries()) });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json', 'set-cookie': 'tracking=1' } });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const KEY = 'Key user-key-1234567890:abcdef';
const SEEDREAM = 'https://queue.fal.run/fal-ai/bytedance/seedream/v4/edit';

const HANDLERS = { GET, POST, PUT };

const call = (method: keyof typeof HANDLERS, target: string, headers: Record<string, string> = {}, body?: unknown) =>
  HANDLERS[method](
    new Request('http://127.0.0.1:3000/api/fal/proxy', {
      method,
      headers: { 'x-fal-target-url': target, 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

describe('/api/fal/proxy', () => {
  it('forwards an allowed call with the user’s own key and nothing else of theirs', async () => {
    vi.stubEnv('FAL_KEY', 'server-key-must-not-be-used');
    const res = await call('POST', SEEDREAM, { authorization: KEY, cookie: 'session=abc' }, { prompt: 'x', image_urls: [] });
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ url: SEEDREAM, method: 'POST' });
    expect(sent[0]!.headers.authorization).toBe(KEY);
    expect(sent[0]!.headers.cookie).toBeUndefined();
    expect(JSON.stringify(sent)).not.toContain('server-key-must-not-be-used');
  });

  it('never falls back to the server key', async () => {
    vi.stubEnv('FAL_KEY', 'server-key-must-not-be-used');
    const res = await call('POST', SEEDREAM, {}, { prompt: 'x', image_urls: [] });
    expect(res.status).toBe(401);
    expect(sent).toEqual([]);
  });

  it.each(['Bearer user-key-1234567890', 'Key ', 'Key has spaces in it', 'user-key-1234567890', 'Key short'])(
    'refuses the key header "%s"',
    async (authorization) => {
      expect((await call('POST', SEEDREAM, { authorization }, {})).status).toBe(401);
      expect(sent).toEqual([]);
    },
  );

  it.each([
    'https://queue.fal.run/fal-ai/flux/dev',
    'https://fal.run/fal-ai/some-other-model',
    'https://evil.example/fal-ai/trellis-2',
    'http://queue.fal.run/fal-ai/trellis-2',
    'https://rest.fal.ai/admin/keys',
  ])('refuses %s', async (target) => {
    expect((await call('POST', target, { authorization: KEY }, {})).status).toBeGreaterThanOrEqual(400);
    expect(sent).toEqual([]);
  });

  it('lets the four endpoints, their status polling, cancelling and storage uploads through', async () => {
    for (const endpoint of ['fal-ai/bytedance/seedream/v4/edit', 'fal-ai/nano-banana-2/edit', 'fal-ai/nano-banana-pro/edit', 'fal-ai/trellis-2']) {
      expect((await call('POST', `https://queue.fal.run/${endpoint}`, { authorization: KEY }, {})).status).toBe(200);
    }
    expect((await call('GET', 'https://queue.fal.run/fal-ai/trellis-2/requests/abc/status', { authorization: KEY })).status).toBe(200);
    expect((await call('GET', 'https://queue.fal.run/fal-ai/bytedance/requests/abc', { authorization: KEY })).status).toBe(200);
    expect((await call('PUT', 'https://queue.fal.run/fal-ai/trellis-2/requests/abc/cancel', { authorization: KEY })).status).toBe(200);
    expect((await call('PUT', 'https://queue.fal.run/fal-ai/bytedance/requests/abc/cancel', { authorization: KEY })).status).toBe(200);
    expect((await call('POST', 'https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3', { authorization: KEY }, { content_type: 'image/jpeg', file_name: 'a.jpg' })).status).toBe(200);
    expect(sent).toHaveLength(9);
  });

  it('is behind the cross-site guard', () => {
    expect(refusalFor({ method: 'POST', headers: new Headers({ host: '127.0.0.1:3000', origin: 'https://evil.example' }) })).toMatchObject({ code: 'cross_site' });
  });
});
