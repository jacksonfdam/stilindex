import { updateProfile } from '@stilindex/db';
import { describe, expect, it } from 'vitest';
import { getContext } from '@/lib/server/context';
import { jsonRequest, withTempDataDir } from '@/tests/temp-data-dir';
import { POST } from './route';

withTempDataDir();

const post = (body: unknown) => POST(jsonRequest('POST', body));

function setBudget(budgetMinSEK: number, budgetMaxSEK: number): void {
  const { db, profile } = getContext();
  updateProfile(db, profile.id, { ...profile, budgetMinSEK, budgetMaxSEK });
}

describe('POST /api/looks/complete', () => {
  it('keeps locked pieces and fills the rest within the maximum', async () => {
    const top = getContext().candidates.find((item) => item.category === 'top')!;
    const res = await post({ pieceIds: [top.id], lockedIds: [top.id] });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.look.pieces.top.item.id).toBe(top.id);
    expect(data.look.pieces.top.locked).toBe(true);
    expect(data.look.pieces.bottom).toBeDefined();
    expect(data.look.pieces.footwear).toBeDefined();
    expect(data.look.totalSEK).toBeLessThanOrEqual(getContext().profile.budgetMaxSEK);
  });

  it('may replace a piece that is not locked', async () => {
    const top = getContext().candidates.find((item) => item.category === 'top')!;
    const data = await (await post({ pieceIds: [top.id], lockedIds: [] })).json();
    expect(data.ok).toBe(true);
    expect(data.look.pieces.top.locked).toBe(false);
  });

  it('completes an empty look', async () => {
    const data = await (await post({ pieceIds: [], lockedIds: [] })).json();
    expect(data.ok).toBe(true);
  });

  it.each([
    ['a junk id', { pieceIds: ['<script>'], lockedIds: [] }],
    ['too many ids', { pieceIds: Array(6).fill('hm:sample-1'), lockedIds: [] }],
    ['a missing field', { pieceIds: [] }],
    ['a non-array', { pieceIds: 'hm:sample-1', lockedIds: [] }],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_input');
  });

  it('reports over-budget when locked pieces exceed the maximum', async () => {
    const ids = (['top', 'bottom', 'footwear'] as const).map((category) => getContext().catalog.find((item) => item.category === category)!.id);
    setBudget(0, 100);
    expect(await (await post({ pieceIds: ids, lockedIds: ids })).json()).toEqual({ ok: false, reason: 'over-budget' });
  });

  it('names the slot nothing fits', async () => {
    setBudget(0, 1_000_000);
    const { db, profile } = getContext();
    updateProfile(db, profile.id, { ...profile, exclusions: ['jeans', 'trousers', 'chinos'] });
    expect(await (await post({ pieceIds: [], lockedIds: [] })).json()).toEqual({ ok: false, reason: 'no-candidates', slot: 'bottom' });
  });
});
