import { describe, expect, it } from 'vitest';
import { StyleReportSchema, type StyleReport } from './report';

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
