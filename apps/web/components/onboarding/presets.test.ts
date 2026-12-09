import { COLOR_VOCAB, STYLE_VOCAB } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { presetById, STYLE_PRESETS } from './presets';
import { TOP_FIT_OPTIONS, TROUSER_FIT_OPTIONS } from './quizOptions';

describe('STYLE_PRESETS', () => {
  it('Dark Streetwear fills the expected answers', () => {
    expect(presetById('dark-streetwear')).toMatchObject({
      trouserCuts: ['wide-leg', 'baggy', 'loose'],
      topFits: ['oversized', 'boxy'],
      palette: ['black', 'charcoal', 'dark grey'],
    });
  });

  it('only uses tags from the canonical vocabularies, so every option filters', () => {
    for (const preset of STYLE_PRESETS) {
      for (const tag of preset.styleTags) expect(STYLE_VOCAB).toContain(tag);
      for (const tag of preset.palette) expect(COLOR_VOCAB).toContain(tag);
      for (const tag of preset.topFits) expect(TOP_FIT_OPTIONS).toContain(tag);
      for (const tag of preset.trouserCuts) expect(TROUSER_FIT_OPTIONS).toContain(tag);
    }
  });
});
