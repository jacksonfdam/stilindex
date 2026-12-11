import { describe, expect, it } from 'vitest';
import { StyleReportSchema, coerceStyleReport, type StyleReport } from './report';

const valid: StyleReport = {
  scoreOutof100: 87,
  styleDirection: { title: 'Modern Classic', summary: 'Timeless, tailored, clean.' },
  facePresence: ['confident', 'symmetrical'],
  hair: {
    recommended: [{ label: 'Classic textured side part', note: 'Keeps natural volume.' }],
    avoid: [{ label: 'Overly long & shaggy', note: 'Softens the jawline.' }],
  },
  grooming: [{ label: 'Beard', note: 'Keep a short stubble.' }],
  silhouettes: {
    recommended: [{ label: 'slim', note: 'Flatters the frame.' }],
    avoid: [{ label: 'oversized', note: 'Hides the shape.' }],
  },
  palette: {
    neutrals: [{ name: 'Navy', hex: '#2a3450', vocab: 'navy' }],
    accents: [{ name: 'Burgundy', hex: '#5b1f28', vocab: null }],
  },
  accessories: {
    recommended: [{ label: 'Classic watch', note: 'Leather or steel.' }],
    avoid: [{ label: 'Chunky chains', note: 'Too loud.' }],
  },
  strengths: ['Strong jawline'],
  focusAreas: ['Experiment with textures'],
  goldenRule: 'Well-fitted clothes always win.',
};

describe('StyleReportSchema', () => {
  it('parses a full valid report', () => {
    expect(StyleReportSchema.parse(valid)).toEqual(valid);
  });

  it('drops a volunteered protected attribute', () => {
    const withGender = { ...valid, gender: 'male', ethnicity: 'x', age: 34 };
    const parsed = StyleReportSchema.parse(withGender) as Record<string, unknown>;
    expect(parsed.gender).toBeUndefined();
    expect(parsed.ethnicity).toBeUndefined();
    expect(parsed.age).toBeUndefined();
  });

  it('rejects a score above 100', () => {
    expect(StyleReportSchema.safeParse({ ...valid, scoreOutof100: 140 }).success).toBe(false);
  });
});

describe('coerceStyleReport', () => {
  it('fills missing sections of a partial report', () => {
    // A small model that stops after palette, like gemma4:12b does.
    const partial = {
      scoreOutof100: 85,
      styleDirection: { title: 'minimalist', summary: 'Clean lines.' },
      facePresence: ['eye-focused'],
      hair: { recommended: [{ label: 'textured crop', note: 'Adds volume.' }], avoid: [] },
      grooming: [],
      silhouettes: { recommended: [{ label: 'relaxed', note: 'Comfortable.' }], avoid: [{ label: 'skinny', note: 'Too tight.' }] },
      palette: { neutrals: [{ name: 'Navy', hex: '#000080', vocab: 'navy' }], accents: [] },
      // accessories, strengths, focusAreas, goldenRule all missing
    };
    const report = coerceStyleReport(partial);
    expect(report).not.toBeNull();
    expect(report!.accessories).toEqual({ recommended: [], avoid: [] });
    expect(report!.strengths).toEqual([]);
    expect(report!.focusAreas).toEqual([]);
    expect(report!.goldenRule).toBe('');
    expect(report!.styleDirection.title).toBe('minimalist');
    expect(StyleReportSchema.safeParse(report).success).toBe(true);
  });

  it('drops malformed swatches and advice instead of failing the whole report', () => {
    const messy = {
      ...valid,
      scoreOutof100: 150, // out of range -> clamped
      palette: {
        neutrals: [
          { name: 'Navy', hex: '#000080', vocab: 'navy' },
          { name: 'Bad', hex: 'not-a-hex', vocab: 'navy' }, // dropped
          { name: 'Silver', hex: '#C0C0C0' }, // missing vocab -> null
        ],
        accents: [],
      },
      silhouettes: {
        recommended: [{ label: 'slim', note: 'Good.' }, { label: '', note: 'no label' }], // second dropped
        avoid: [],
      },
    };
    const report = coerceStyleReport(messy);
    expect(report).not.toBeNull();
    expect(report!.scoreOutof100).toBe(100);
    expect(report!.palette.neutrals).toHaveLength(2);
    expect(report!.palette.neutrals[1]).toEqual({ name: 'Silver', hex: '#C0C0C0', vocab: null });
    expect(report!.silhouettes.recommended).toHaveLength(1);
    expect(StyleReportSchema.safeParse(report).success).toBe(true);
  });

  it('returns null when there is no usable style direction', () => {
    expect(coerceStyleReport({ palette: { neutrals: [], accents: [] } })).toBeNull();
    expect(coerceStyleReport('nope')).toBeNull();
    expect(coerceStyleReport(null)).toBeNull();
  });
});
