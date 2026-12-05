import { expect, it } from 'vitest';
import { makeProduct, profile, wardrobe } from '../testing/fixtures';
import { suggestLooks } from './assemble';
import { buildLook } from './look';
import { swapCandidates } from './swap';

const firstLook = () => {
  const [look] = suggestLooks({ candidates: wardrobe(6), profile, limit: 1 });
  if (!look) throw new Error('expected a suggested look');
  return look;
};

it('offers same-slot replacements that keep the look at or under the maximum', () => {
  const look = firstLook();
  const currentId = look.pieces.bottom!.item.id;
  const tooDear = makeProduct({ id: 'zalando:gold', category: 'bottom', priceSEK: 8000, colorTags: ['black'] });
  const options = swapCandidates({ look, slot: 'bottom', candidates: [...wardrobe(6), tooDear], profile });

  expect(options.length).toBeGreaterThan(0);
  expect(options.every((option) => option.category === 'bottom' && option.id !== currentId)).toBe(true);
  expect(options.some((option) => option.id === 'zalando:gold')).toBe(false);
});

it('returns at most eight options by default, and honours a smaller limit', () => {
  const look = firstLook();
  expect(swapCandidates({ look, slot: 'top', candidates: wardrobe(20), profile }).length).toBe(8);
  expect(swapCandidates({ look, slot: 'top', candidates: wardrobe(20), profile, limit: 3 }).length).toBe(3);
});

it('ranks better-matching options first', () => {
  const look = firstLook();
  const onProfile = makeProduct({ id: 'hm:on', category: 'top', priceSEK: 300, colorTags: ['black'], styleTags: ['rock', 'punk', 'techwear'], fitTags: ['boxy'] });
  const offProfile = makeProduct({ id: 'hm:off', category: 'top', priceSEK: 100, colorTags: ['pink'], fitTags: ['slim'] });
  const options = swapCandidates({ look, slot: 'top', candidates: [offProfile, onProfile], profile });
  expect(options.map((option) => option.id)).toEqual(['hm:on', 'hm:off']);
});

it('lists replacements that keep the look inside the range before ones that drop it under the minimum', () => {
  const piece = (item: ReturnType<typeof makeProduct>) => ({ kind: 'product', item, locked: false }) as const;
  const range = { ...profile, budgetMinSEK: 2200, budgetMaxSEK: 4500 };
  const look = buildLook(
    {
      top: piece(makeProduct({ id: 'hm:top', category: 'top', priceSEK: 400 })),
      bottom: piece(makeProduct({ id: 'hm:bottom', category: 'bottom', priceSEK: 900 })),
      footwear: piece(makeProduct({ id: 'hm:shoes', category: 'footwear', priceSEK: 1000 })),
    },
    range,
    'built',
  );
  const bestButTooCheap = makeProduct({ id: 'hm:a', category: 'top', priceSEK: 200, colorTags: ['black'], styleTags: ['rock', 'punk', 'techwear'], fitTags: ['boxy'] });
  const plainButInRange = makeProduct({ id: 'hm:b', category: 'top', priceSEK: 350, colorTags: ['pink'] });
  const options = swapCandidates({ look, slot: 'top', candidates: [bestButTooCheap, plainButInRange], profile: range });
  expect(options.map((option) => option.id)).toEqual(['hm:b', 'hm:a']);
});
