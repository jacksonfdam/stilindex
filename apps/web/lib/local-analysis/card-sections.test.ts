import type { StyleReport } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { reportToCardSections } from './card-sections';

const base: StyleReport = {
  scoreOutof100: 87,
  styleDirection: { title: 'Modern Classic', summary: 'Clean.' },
  facePresence: ['confident'],
  hair: { recommended: [{ label: 'Side part', note: 'Volume.' }], avoid: [] },
  grooming: [{ label: 'Beard', note: 'Stubble.' }],
  silhouettes: { recommended: [{ label: 'slim', note: '' }], avoid: [{ label: 'oversized', note: '' }] },
  palette: { neutrals: [{ name: 'Navy', hex: '#2a3450', vocab: 'navy' }], accents: [] },
  accessories: { recommended: [{ label: 'Watch', note: '' }], avoid: [] },
  strengths: ['Jawline'],
  focusAreas: ['Textures'],
  goldenRule: 'Fit wins.',
};

describe('reportToCardSections', () => {
  it('produces one section per report area, in display order', () => {
    const titles = reportToCardSections(base).map((s) => s.title);
    expect(titles).toEqual(['Hairstyle', 'Grooming', 'Silhouettes', 'Accessories']);
  });

  it('splits recommended and avoid, and tolerates empty avoid lists', () => {
    const hair = reportToCardSections(base).find((s) => s.title === 'Hairstyle')!;
    expect(hair.recommended.map((a) => a.label)).toEqual(['Side part']);
    expect(hair.avoid).toEqual([]);
  });
});
