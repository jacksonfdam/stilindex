import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { makeOwned } from '@stilindex/core/testing';
import { listOwned, resolveDataDir } from '@stilindex/db';
import { describe, expect, it } from 'vitest';
import { getContext } from '@/lib/server/context';
import { OWNED_MAX_BYTES, ownedImagePath, sniffImageType } from '@/lib/server/owned-files';
import { routeParams, withTempDataDir } from '@/tests/temp-data-dir';
import { GET as IMAGE } from './[id]/image/route';
import { DELETE } from './[id]/route';
import { POST } from './route';

withTempDataDir();

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

const upload = (file: File | null, fields: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ title: 'Black boots', category: 'footwear', color: 'black', ...fields })) {
    form.set(key, value);
  }
  if (file) form.set('image', file);
  return POST(new Request('http://127.0.0.1/api/owned', { method: 'POST', body: form }));
};

const request = () => new Request('http://127.0.0.1/api/owned');

describe('sniffImageType', () => {
  it('recognises images by their leading bytes only', () => {
    expect(sniffImageType(PNG)).toBe('image/png');
    expect(sniffImageType(JPEG)).toBe('image/jpeg');
    expect(sniffImageType(WEBP)).toBe('image/webp');
    expect(sniffImageType(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe('POST /api/owned', () => {
  it('stores an image under a generated name and serves it back', async () => {
    const res = await upload(new File([PNG], '../../../etc/passwd.png', { type: 'image/png' }), { fit: 'regular' });
    expect(res.status).toBe(201);
    const item = await res.json();
    expect(item.id).toMatch(/^owned:[0-9a-f-]{36}$/);
    expect(item.imagePath).toMatch(/^owned\/[0-9a-f-]{36}\.png$/);
    expect(item).toMatchObject({ title: 'Black boots', category: 'footwear', colorTags: ['black'], fitTags: ['regular'] });
    expect(existsSync(resolve(resolveDataDir(), item.imagePath))).toBe(true);

    const image = await IMAGE(request(), routeParams({ id: item.id }));
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(image.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(PNG);

    expect(listOwned(getContext().db).map((owned) => owned.id)).toContain(item.id);
  });

  it('trusts the bytes, not the declared type', async () => {
    const res = await upload(new File([JPEG], 'photo.png', { type: 'image/png' }));
    expect((await res.json()).imagePath).toMatch(/\.jpg$/);
  });

  it('rejects a file that is not an image, whatever it claims', async () => {
    const before = listOwned(getContext().db).length;
    const res = await upload(new File(['<script>alert(1)</script>'], 'x.png', { type: 'image/png' }));
    expect(res.status).toBe(415);
    expect((await res.json()).error.code).toBe('unsupported_type');
    expect(listOwned(getContext().db)).toHaveLength(before);
  });

  it('rejects an oversized file', async () => {
    const res = await upload(new File([new Uint8Array(OWNED_MAX_BYTES + 1)], 'big.png', { type: 'image/png' }));
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe('too_large');
  });

  it.each([
    ['an unknown category', { category: 'hat' }],
    ['an empty title', { title: '' }],
    ['an over-long title', { title: 'x'.repeat(61) }],
    ['an unknown colour', { color: 'rainbow' }],
    ['an unknown fit', { fit: 'enormous' }],
  ])('rejects %s with 400', async (_label, fields) => {
    const res = await upload(new File([PNG], 'a.png'), fields);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_input');
  });

  it('rejects a request without a file, or that is not a form', async () => {
    expect((await upload(null)).status).toBe(400);
    const res = await POST(new Request('http://127.0.0.1/api/owned', { method: 'POST', body: '{"title":"x"}', headers: { 'content-type': 'application/json' } }));
    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/owned/[id]', () => {
  it('deletes the row and the file', async () => {
    const item = await (await upload(new File([PNG], 'a.png'))).json();
    expect((await DELETE(request(), routeParams({ id: item.id }))).status).toBe(204);
    expect(existsSync(resolve(resolveDataDir(), item.imagePath))).toBe(false);
    expect((await DELETE(request(), routeParams({ id: item.id }))).status).toBe(404);
    expect((await IMAGE(request(), routeParams({ id: item.id }))).status).toBe(404);
  });
});

describe('ownedImagePath', () => {
  it('refuses a path outside the owned directory', () => {
    expect(() => ownedImagePath({ ...makeOwned(), imagePath: '../stilindex.db' })).toThrow();
    expect(() => ownedImagePath({ ...makeOwned(), imagePath: 'owned/../../secret' })).toThrow();
    expect(() => ownedImagePath({ ...makeOwned(), imagePath: '/etc/passwd' })).toThrow();
  });

  it('resolves a path inside it', () => {
    expect(ownedImagePath({ ...makeOwned(), imagePath: 'owned/abc.png' })).toBe(resolve(resolveDataDir(), 'owned', 'abc.png'));
  });
});
