import { expect, it } from 'vitest';
import { makeOwned, makeProduct, profile } from '../testing/fixtures';
import { buildLook, lookId } from './look';

it('gives the same id for the same pieces in any order', () => {
  expect(lookId(['b', 'a'])).toBe(lookId(['a', 'b']));
  expect(lookId(['a', 'b'])).toMatch(/^lk_[0-9a-f]{8}$/);
  expect(lookId(['a', 'c'])).not.toBe(lookId(['a', 'b']));
});

it('counts owned pieces as 0 kr', () => {
  const look = buildLook(
    {
      top: { kind: 'product', item: makeProduct({ category: 'top', priceSEK: 300 }), locked: false },
      footwear: { kind: 'owned', item: makeOwned({ category: 'footwear' }), locked: true },
    },
    profile,
    'built',
  );
  expect(look.totalSEK).toBe(300);
  expect(look.budget).toEqual({ status: 'under', deltaSEK: 1700 });
  expect(look.matchReasons.length).toBeLessThanOrEqual(3);
  expect(look.origin).toBe('built');
  expect(look.alternatives).toEqual({});
});

it('titles a look from its shared style and colour', () => {
  const piece = (category: 'top' | 'bottom') =>
    ({
      kind: 'product',
      item: makeProduct({ id: `zalando:${category}`, category, colorTags: ['black'], styleTags: ['punk'] }),
      locked: false,
    }) as const;
  expect(buildLook({ top: piece('top'), bottom: piece('bottom') }, profile, 'suggested').title).toBe('Punk · Black');
});

it('still titles a look whose pieces carry no tags', () => {
  const look = buildLook({ top: { kind: 'product', item: makeProduct(), locked: false } }, profile, 'built');
  expect(look.title).toBe('Everyday · Mixed');
});
