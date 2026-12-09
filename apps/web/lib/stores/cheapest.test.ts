import { makeProduct, profile } from '@stilindex/core/testing';
import { describe, expect, it } from 'vitest';
import { resolveLook } from '@/lib/server/looks';
import { cheapestSwap } from './cheapest';

const top = makeProduct({ id: 'zalando:top', category: 'top', priceSEK: 300, brand: 'Nordvakt', title: 'Boxy Tee' });
const cheaperTop = makeProduct({ id: 'hm:top', storeId: 'hm', category: 'top', priceSEK: 250, brand: 'Nordvakt', title: 'Boxy Tee' });
const bottom = makeProduct({ id: 'boozt:bottom', storeId: 'boozt', category: 'bottom', priceSEK: 900 });
const catalog = [top, cheaperTop, bottom];
const ctx = { catalog, candidates: catalog, owned: [], profile };

describe('cheapestSwap', () => {
  it('swaps each piece to its lowest-priced offer and reports the saving', () => {
    const { look } = resolveLook([top.id, bottom.id], ctx);
    const result = cheapestSwap(look!);
    expect(result.pieceIds).toEqual(['hm:top', 'boozt:bottom']);
    expect(result.totalSEK).toBe(1150);
    expect(result.savingSEK).toBe(50);
  });

  it('reports no saving when the look is already cheapest', () => {
    const { look } = resolveLook([bottom.id], ctx);
    expect(cheapestSwap(look!).savingSEK).toBe(0);
  });
});
