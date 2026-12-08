import { describe, expect, it } from 'vitest';
import { filterCandidates, suggestLooks, type StyleProfile } from '@stilindex/core';
import { SAMPLE_CATALOG } from './seed';

describe('women sample products', () => {
  it('ships enough women samples for a real first feed', () => {
    const women = SAMPLE_CATALOG.filter((product) => product.department === 'women');
    expect(women.length).toBeGreaterThanOrEqual(20);
  });

  it('gives a representative women profile at least one look', () => {
    const profile: StyleProfile = {
      id: 'w',
      name: 'Minimal',
      department: 'women',
      age: null,
      heightCm: null,
      weightKg: null,
      proportions: '',
      trouserCuts: ['straight'],
      topFits: ['regular', 'slim'],
      styleTags: ['minimalist'],
      palette: ['black', 'white'],
      exclusions: [],
      budgetMinSEK: 0,
      budgetMaxSEK: 10000,
    };
    const candidates = filterCandidates(SAMPLE_CATALOG, profile);
    expect(suggestLooks({ candidates, profile, limit: 4 }).length).toBeGreaterThan(0);
  });
});
