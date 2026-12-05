import { describe, expect, it } from 'vitest';
import { filterCandidates, matchesExclusion } from './filter';
import { makeProduct, profile } from '../testing/fixtures';

const p = (title: string, extra: Parameters<typeof makeProduct>[0] = {}) => makeProduct({ title, ...extra });

describe('matchesExclusion', () => {
  it.each([
    ['Slim fit jeans', 'skinny jeans', true],
    ['Skinny Jeans svart', 'skinny jeans', true],
    ['Wide jeans', 'skinny jeans', false],
    ['Skinny chinos', 'skinny jeans', false],
    ['Band T-shirt Tour 1984', 'band tees', true],
    ['Waistband tee', 'band tees', false],
    ['Logo hoodie', 'large logos', true],
    ['Plain hoodie', 'large logos', false],
  ])('%s vs "%s" is %s', (title, phrase, expected) => {
    expect(matchesExclusion(p(title), phrase)).toBe(expected);
  });

  it('matches through tags as well as the title', () => {
    expect(matchesExclusion(p('Jeans', { fitTags: ['skinny'] }), 'skinny jeans')).toBe(true);
  });

  it('an empty or filler-only phrase matches nothing', () => {
    expect(matchesExclusion(p('Anything'), '  ')).toBe(false);
    expect(matchesExclusion(p('Anything'), 'no large')).toBe(false);
  });
});

describe('filterCandidates', () => {
  it('drops excluded, out-of-stock and wrong-department items', () => {
    const kept = filterCandidates(
      [
        p('Wide jeans', { id: 'a' }),
        p('Skinny jeans', { id: 'b' }),
        p('Boxy tee', { id: 'c', inStock: false }),
        p('Wrap dress', { id: 'd', department: 'women' }),
        p('Scarf', { id: 'e', department: 'all' }),
      ],
      profile,
    );
    expect(kept.map((item) => item.id)).toEqual(['a', 'e']);
  });

  it('keeps every department for a profile set to all', () => {
    const kept = filterCandidates([p('Wrap dress', { id: 'd', department: 'women' })], { ...profile, department: 'all' });
    expect(kept.map((item) => item.id)).toEqual(['d']);
  });
});

describe('matchesExclusion and plural forms', () => {
  it('does not confuse shorts with short sleeves, or boots with a boot cut', () => {
    expect(matchesExclusion(p('Short sleeve shirt'), 'shorts')).toBe(false);
    expect(matchesExclusion(p('Cargo shorts'), 'shorts')).toBe(true);
    expect(matchesExclusion(p('Boot cut jeans'), 'boots')).toBe(false);
    expect(matchesExclusion(p('Chunky boots'), 'boots')).toBe(true);
  });

  it('matches singular and plural either way round', () => {
    expect(matchesExclusion(p('Band tees 3-pack'), 'band tee')).toBe(true);
    expect(matchesExclusion(p('Band T-shirts'), 'band tees')).toBe(true);
    expect(matchesExclusion(p('Hoodie with logos'), 'logo')).toBe(true);
  });
});
