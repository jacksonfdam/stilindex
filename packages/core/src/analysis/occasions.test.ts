import { describe, expect, it } from 'vitest';
import { StyleProfileInputSchema } from '../schema';
import type { StyleReport } from './report';
import { OCCASIONS, deriveOccasionProfiles } from './occasions';

const report: StyleReport = {
  scoreOutof100: 80,
  styleDirection: { title: 'Modern Classic', summary: '' },
  facePresence: [],
  hair: { recommended: [], avoid: [] },
  grooming: [],
  silhouettes: {
    recommended: [
      { label: 'slim', note: '' },
      { label: 'regular', note: '' },
    ],
    avoid: [{ label: 'oversized', note: '' }],
  },
  palette: {
    neutrals: [
      { name: 'Navy', hex: '#2a3450', vocab: 'navy' },
      { name: 'Chartreuse', hex: '#7fff00', vocab: 'chartreuse' },
    ],
    accents: [{ name: 'Burgundy', hex: '#5b1f28', vocab: null }],
  },
  accessories: { recommended: [], avoid: [{ label: 'chunky chains', note: '' }] },
  strengths: [],
  focusAreas: [],
  goldenRule: '',
};

const opts = { department: 'men' as const, budget: { minSEK: 500, maxSEK: 3000 } };

describe('deriveOccasionProfiles', () => {
  it('returns one profile per occasion, named for it', () => {
    const profiles = deriveOccasionProfiles(report, opts);
    expect(profiles).toHaveLength(OCCASIONS.length);
    expect(profiles.map((p) => p.name)).toEqual(OCCASIONS.map((o) => o.label));
  });

  it('keeps only canonical palette tags', () => {
    const palette = deriveOccasionProfiles(report, opts)[0]!.palette;
    expect(palette).toContain('navy');
    expect(palette).not.toContain('chartreuse');
  });

  it('turns avoided silhouettes and accessories into exclusions', () => {
    for (const profile of deriveOccasionProfiles(report, opts)) {
      expect(profile.exclusions).toContain('oversized');
      expect(profile.exclusions).toContain('chunky chains');
    }
  });

  it('produces profiles that pass the StyleProfileInput schema', () => {
    for (const profile of deriveOccasionProfiles(report, opts)) {
      expect(StyleProfileInputSchema.safeParse(profile).success).toBe(true);
    }
  });
});
