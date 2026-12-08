import { describe, expect, it } from 'vitest';
import { COLOR_VOCAB, FIT_VOCAB, STYLE_VOCAB } from '@stilindex/core';
import { COLOR_OPTIONS, DEALBREAKER_PRESETS, STYLE_GROUPS, TOP_FIT_OPTIONS, TROUSER_FIT_OPTIONS } from './quizOptions';

describe('quizOptions', () => {
  it('covers every style tag exactly once across the groups', () => {
    const grouped = STYLE_GROUPS.flatMap((group) => group.tags);
    expect(new Set(grouped)).toEqual(new Set(STYLE_VOCAB));
    expect(grouped.length).toBe(STYLE_VOCAB.length);
  });

  it('offers a swatch for every colour', () => {
    expect(new Set(COLOR_OPTIONS.map((option) => option.tag))).toEqual(new Set(COLOR_VOCAB));
    for (const option of COLOR_OPTIONS) {
      expect(option.hex).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('covers every fit across top fits and trouser cuts', () => {
    const fits = new Set([...TOP_FIT_OPTIONS, ...TROUSER_FIT_OPTIONS]);
    expect(FIT_VOCAB.every((fit) => fits.has(fit))).toBe(true);
  });

  it('maps each dealbreaker preset to an exclusion phrase', () => {
    expect(DEALBREAKER_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of DEALBREAKER_PRESETS) {
      expect(preset.label.length).toBeGreaterThan(0);
      expect(preset.phrase.length).toBeGreaterThan(0);
    }
  });
});
