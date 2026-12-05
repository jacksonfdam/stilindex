import { expect, it } from 'vitest';
import { scoreItem } from './score';
import { makeProduct, profile } from '../testing/fixtures';

it('scores palette, style and fit by weight', () => {
  const item = makeProduct({ category: 'bottom', colorTags: ['black'], styleTags: [], fitTags: ['wide-leg'] });
  expect(scoreItem(item, profile)).toBeCloseTo(0.65, 5);
});

it('ranks an on-profile piece above an off-profile one', () => {
  const on = makeProduct({ category: 'bottom', colorTags: ['black'], styleTags: ['rock', 'punk'], fitTags: ['baggy'] });
  const off = makeProduct({ category: 'bottom', colorTags: ['blue'], styleTags: [], fitTags: ['slim'] });
  expect(scoreItem(on, profile)).toBeGreaterThan(scoreItem(off, profile));
});

it('treats missing tags as neutral, not as a mismatch', () => {
  const bare = makeProduct({ category: 'footwear', colorTags: [], styleTags: [], fitTags: [] });
  expect(scoreItem(bare, profile)).toBeCloseTo(0.4 * 0.5 + 0.25 * 0.5, 5);
});

it('caps the style share at one and stays within 0 to 1', () => {
  const loud = makeProduct({
    category: 'top',
    colorTags: ['black'],
    styleTags: ['rock', 'punk', 'post-punk', 'techwear'],
    fitTags: ['boxy'],
  });
  expect(scoreItem(loud, profile)).toBeCloseTo(1, 5);
});

it('gives no style credit when the profile has no style tags', () => {
  const item = makeProduct({ category: 'top', colorTags: ['black'], styleTags: ['rock'], fitTags: ['boxy'] });
  expect(scoreItem(item, { ...profile, styleTags: [] })).toBeCloseTo(0.65, 5);
});
