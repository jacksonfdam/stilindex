import { makeOwned, makeProduct, profile } from '@stilindex/core/testing';
import { expect, it } from 'vitest';
import { resolveLook } from './looks';

const top = makeProduct({ id: 'zalando:top', category: 'top', priceSEK: 300, brand: 'Nordvakt', title: 'Boxy Tee' });
const sameTopElsewhere = makeProduct({ id: 'hm:top', storeId: 'hm', category: 'top', priceSEK: 250, brand: 'Nordvakt', title: 'Boxy Tee' });
const bottom = makeProduct({ id: 'boozt:bottom', storeId: 'boozt', category: 'bottom', priceSEK: 900 });
const boots = makeProduct({ id: 'carlings:boots', storeId: 'carlings', category: 'footwear', priceSEK: 1500 });
const ownedBoots = makeOwned({ id: 'owned:boots', category: 'footwear' });
const catalog = [top, sameTopElsewhere, bottom, boots];
const ctx = { catalog, candidates: catalog, owned: [ownedBoots], profile };

it('builds a look from known ids and reports the rest as missing', () => {
  const result = resolveLook([top.id, 'zalando:gone', bottom.id], ctx);
  expect(Object.keys(result.look!.pieces).sort()).toEqual(['bottom', 'top']);
  expect(result.missing).toEqual(['zalando:gone']);
  expect(result.look!.origin).toBe('built');
  expect(result.look!.totalSEK).toBe(1200);
});

it('keeps the first piece when two share a slot', () => {
  const result = resolveLook([boots.id, ownedBoots.id], ctx);
  expect(result.look!.pieces.footwear?.item.id).toBe(boots.id);
  expect(result.missing).toEqual([ownedBoots.id]);
});

it('resolves owned pieces at 0 kr', () => {
  const result = resolveLook([ownedBoots.id], ctx);
  expect(result.look!.pieces.footwear?.kind).toBe('owned');
  expect(result.look!.totalSEK).toBe(0);
});

it('attaches offers from other stores', () => {
  const result = resolveLook([top.id], ctx);
  expect(result.look!.alternatives[top.id]).toMatchObject([{ storeId: 'hm', match: 'same', product: { id: 'hm:top' } }]);
});

it('returns a null look when nothing resolves', () => {
  expect(resolveLook(['hm:x'], ctx)).toEqual({ look: null, missing: ['hm:x'] });
  expect(resolveLook([], ctx)).toEqual({ look: null, missing: [] });
});

it('never suggests a similar item the profile excludes', () => {
  const jeans = makeProduct({ id: 'zalando:jeans', category: 'bottom', priceSEK: 900, brand: 'Nordvakt', title: 'Wide Jeans', colorTags: ['black'] });
  const skinny = makeProduct({ id: 'hm:skinny', storeId: 'hm', category: 'bottom', priceSEK: 300, brand: 'Asfalt', title: 'Skinny Jeans', colorTags: ['black'] });
  const all = [jeans, skinny];

  const unfiltered = resolveLook([jeans.id], { catalog: all, candidates: all, owned: [], profile });
  expect(unfiltered.look!.alternatives[jeans.id]).toHaveLength(1);

  const filtered = resolveLook([jeans.id], { catalog: all, candidates: [jeans], owned: [], profile });
  expect(filtered.look!.alternatives[jeans.id]).toEqual([]);
});
