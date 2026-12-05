import { expect, it } from 'vitest';
import { z } from 'zod';
import { parseBody } from './http';

const schema = z.object({ name: z.string() });
const request = (contentType: string | null, body: string) =>
  new Request('http://127.0.0.1/api', { method: 'POST', body, headers: contentType ? { 'content-type': contentType } : {} });

it('accepts a JSON body', async () => {
  expect(await parseBody(request('application/json', '{"name":"x"}'), schema)).toEqual({ ok: true, data: { name: 'x' } });
  expect((await parseBody(request('application/json; charset=utf-8', '{"name":"x"}'), schema)).ok).toBe(true);
});

it.each(['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data'])(
  'refuses a %s body, which a cross-site form can send without asking',
  async (contentType) => {
    const parsed = await parseBody(request(contentType, '{"name":"x"}'), schema);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.response.status).toBe(415);
      expect((await parsed.response.json()).error.code).toBe('unsupported_type');
    }
  },
);
