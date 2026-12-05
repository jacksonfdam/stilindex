import { expect, it } from 'vitest';
import { makeProduct, profile, wardrobe } from '../testing/fixtures';
import { suggestLooks } from './assemble';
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
