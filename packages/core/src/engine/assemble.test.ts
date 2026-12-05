import { describe, expect, it } from 'vitest';
import { makeOwned, makeProduct, profile, wardrobe } from '../testing/fixtures';
import { completeLook, slotCounts, suggestLooks } from './assemble';

describe('suggestLooks', () => {
  it('suggests only looks inside the budget, each with the three required slots', () => {
    const looks = suggestLooks({ candidates: wardrobe(6), profile, limit: 5 });
    expect(looks).toHaveLength(5);
    for (const look of looks) {
      expect(look.budget.status).toBe('within');
      expect(look.origin).toBe('suggested');
      for (const slot of ['top', 'bottom', 'footwear'] as const) expect(look.pieces[slot]).toBeDefined();
    }
  });

  it('uses no product in more than two looks', () => {
    const uses = new Map<string, number>();
    for (const look of suggestLooks({ candidates: wardrobe(6), profile, limit: 8 })) {
      for (const piece of Object.values(look.pieces)) uses.set(piece.item.id, (uses.get(piece.item.id) ?? 0) + 1);
    }
    expect(uses.size).toBeGreaterThan(0);
    expect(Math.max(...uses.values())).toBeLessThanOrEqual(2);
  });

  it('is deterministic whatever order the candidates arrive in', () => {
    const forward = suggestLooks({ candidates: wardrobe(6), profile, limit: 5 });
    const backward = suggestLooks({ candidates: wardrobe(6).reverse(), profile, limit: 5 });
    expect(backward.map((look) => look.id)).toEqual(forward.map((look) => look.id));
  });

  it('returns looks ordered best first', () => {
    const scores = suggestLooks({ candidates: wardrobe(6), profile, limit: 5 }).map((look) => look.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it('returns nothing when a required slot is empty', () => {
    const noShoes = wardrobe(6).filter((item) => item.category !== 'footwear');
    expect(suggestLooks({ candidates: noShoes, profile, limit: 5 })).toEqual([]);
    expect(suggestLooks({ candidates: [], profile, limit: 5 })).toEqual([]);
  });

  it('returns nothing when no combination fits the budget range', () => {
    const tight = { ...profile, budgetMinSEK: 0, budgetMaxSEK: 100 };
    const lavish = { ...profile, budgetMinSEK: 900_000, budgetMaxSEK: 1_000_000 };
    expect(suggestLooks({ candidates: wardrobe(6), profile: tight, limit: 5 })).toEqual([]);
    expect(suggestLooks({ candidates: wardrobe(6), profile: lavish, limit: 5 })).toEqual([]);
  });
});

describe('slotCounts', () => {
  it('counts candidates per slot, including zeros', () => {
    expect(slotCounts(wardrobe(2).filter((item) => item.category !== 'bottom'))).toEqual({
      top: 2,
      outerwear: 2,
      bottom: 0,
      footwear: 2,
      accessory: 2,
    });
  });
});

describe('completeLook', () => {
  it('completes around locked pieces and keeps them', () => {
    const lockedTop = makeProduct({ id: 'hm:top', storeId: 'hm', category: 'top', priceSEK: 299 });
    const result = completeLook({
      locked: { top: { kind: 'product', item: lockedTop, locked: true } },
      candidates: wardrobe(4),
      profile,
    });
    if (!result.ok) throw new Error(`expected a look, got ${result.reason}`);
    expect(result.look.pieces.top?.item.id).toBe('hm:top');
    expect(result.look.pieces.top?.locked).toBe(true);
    expect(result.look.pieces.bottom).toBeDefined();
    expect(result.look.pieces.footwear).toBeDefined();
    expect(result.look.totalSEK).toBeLessThanOrEqual(4500);
    expect(result.look.origin).toBe('built');
  });

  it('builds around an owned piece at no cost', () => {
    const boots = makeOwned({ id: 'owned:boots', category: 'footwear' });
    const result = completeLook({
      locked: { footwear: { kind: 'owned', item: boots, locked: true } },
      candidates: wardrobe(4),
      profile,
    });
    if (!result.ok) throw new Error(`expected a look, got ${result.reason}`);
    expect(result.look.pieces.footwear?.item.id).toBe('owned:boots');
    const bought = Object.values(result.look.pieces).filter((piece) => piece.kind === 'product');
    expect(result.look.totalSEK).toBe(bought.reduce((sum, piece) => sum + piece.item.priceSEK, 0));
  });

  it('may land under the minimum, since the user is choosing', () => {
    const result = completeLook({ locked: {}, candidates: wardrobe(4), profile: { ...profile, budgetMinSEK: 4400 } });
    expect(result.ok).toBe(true);
  });

  it('names the empty required slot', () => {
    const noBottoms = wardrobe(4).filter((item) => item.category !== 'bottom');
    expect(completeLook({ locked: {}, candidates: noBottoms, profile })).toEqual({
      ok: false,
      reason: 'no-candidates',
      slot: 'bottom',
    });
  });

  it('reports over-budget when locked pieces leave no room', () => {
    const pricey = makeProduct({ category: 'top', priceSEK: 9000 });
    expect(
      completeLook({ locked: { top: { kind: 'product', item: pricey, locked: true } }, candidates: wardrobe(4), profile }),
    ).toEqual({ ok: false, reason: 'over-budget' });
  });
});

describe('budget-aware candidate selection', () => {
  const cheap = (['top', 'bottom', 'footwear'] as const).map((category) =>
    makeProduct({ id: `hm:cheap-${category}`, storeId: 'hm', category, priceSEK: 50, colorTags: ['pink'] }),
  );

  it('finds a look when only cheaper, lower-scoring pieces fit the budget', () => {
    const tight = { ...profile, budgetMinSEK: 0, budgetMaxSEK: 200 };
    const looks = suggestLooks({ candidates: [...wardrobe(14), ...cheap], profile: tight, limit: 3 });
    expect(looks.length).toBeGreaterThan(0);
    expect(looks.every((look) => look.totalSEK <= 200)).toBe(true);
  });

  it('completes an empty look under a tight budget instead of reporting over-budget', () => {
    const tight = { ...profile, budgetMinSEK: 0, budgetMaxSEK: 200 };
    const result = completeLook({ locked: {}, candidates: [...wardrobe(14), ...cheap], profile: tight });
    expect(result.ok).toBe(true);
  });
});

describe('completeLook and the minimum budget', () => {
  it('prefers a look inside the range over a better-scoring one under the minimum', () => {
    // The best-scoring combination totals 3 800 kr; only combinations with pricier required pieces reach 3 850.
    const result = completeLook({ locked: {}, candidates: wardrobe(4), profile: { ...profile, budgetMinSEK: 3850 } });
    if (!result.ok) throw new Error(`expected a look, got ${result.reason}`);
    expect(result.look.budget.status).toBe('within');
    expect(result.look.totalSEK).toBeGreaterThanOrEqual(3850);
  });

  it('still lands under the minimum when nothing reaches it', () => {
    const result = completeLook({ locked: {}, candidates: wardrobe(4), profile: { ...profile, budgetMinSEK: 4400 } });
    if (!result.ok) throw new Error(`expected a look, got ${result.reason}`);
    expect(result.look.budget.status).toBe('under');
  });
});
