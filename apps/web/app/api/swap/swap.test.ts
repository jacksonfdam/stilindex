import { suggestLooks, type ProductItem } from '@stilindex/core';
import { expect, it } from 'vitest';
import { encodePieces } from '@/lib/pieces';
import { getContext } from '@/lib/server/context';
import { withTempDataDir } from '@/tests/temp-data-dir';
import { GET } from './route';

withTempDataDir();

const get = (query: string) => GET(new Request(`http://127.0.0.1/api/swap?${query}`));

it('rejects an unknown or missing slot', async () => {
  const res = await get('pieces=hm:sample-1&slot=hat');
  expect(res.status).toBe(400);
  expect((await res.json()).error.code).toBe('invalid_input');
  expect((await get('pieces=hm:sample-1')).status).toBe(400);
});

it('answers 404 when no piece exists', async () => {
  const res = await get('pieces=hm:nope&slot=top');
  expect(res.status).toBe(404);
  expect((await res.json()).error.code).toBe('not_found');
  expect((await get('slot=top')).status).toBe(404);
});

it('returns same-slot candidates that are not already in the look', async () => {
  const { candidates, profile } = getContext();
  const [look] = suggestLooks({ candidates, profile, limit: 1 });
  const ids = Object.values(look!.pieces).map((piece) => piece.item.id);

  const res = await get(`pieces=${encodeURIComponent(encodePieces(ids))}&slot=bottom`);
  expect(res.status).toBe(200);
  const body = (await res.json()) as { candidates: ProductItem[] };
  expect(body.candidates.length).toBeGreaterThan(0);
  expect(body.candidates.every((item) => item.category === 'bottom' && !ids.includes(item.id))).toBe(true);
});
