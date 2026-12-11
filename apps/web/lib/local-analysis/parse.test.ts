import { describe, expect, it } from 'vitest';
import { parseReport } from './parse';

const valid = JSON.stringify({
  scoreOutof100: 80,
  styleDirection: { title: 'Modern Classic', summary: '' },
  facePresence: [],
  hair: { recommended: [], avoid: [] },
  grooming: [],
  silhouettes: { recommended: [], avoid: [] },
  palette: { neutrals: [], accents: [] },
  accessories: { recommended: [], avoid: [] },
  strengths: [],
  focusAreas: [],
  goldenRule: '',
  gender: 'male',
});

describe('parseReport', () => {
  it('accepts a valid JSON report', () => {
    const result = parseReport(valid);
    expect(result.ok).toBe(true);
  });

  it('drops a volunteered protected attribute', () => {
    const result = parseReport(valid);
    expect(result.ok && 'gender' in result.report).toBe(false);
  });

  it('rejects prose or truncated output', () => {
    expect(parseReport('Here is your report: {').ok).toBe(false);
    expect(parseReport('').ok).toBe(false);
  });

  it('accepts a partial report that omits later sections', () => {
    const partial = JSON.stringify({
      scoreOutof100: 85,
      styleDirection: { title: 'minimalist', summary: 'Clean lines.' },
      facePresence: ['eye-focused'],
      hair: { recommended: [{ label: 'textured crop', note: 'Volume.' }], avoid: [] },
      grooming: [],
      silhouettes: { recommended: [{ label: 'relaxed', note: 'Easy.' }], avoid: [] },
      palette: { neutrals: [{ name: 'Navy', hex: '#000080', vocab: 'navy' }], accents: [] },
    });
    const result = parseReport(partial);
    expect(result.ok).toBe(true);
    expect(result.ok && result.report.accessories).toEqual({ recommended: [], avoid: [] });
  });

  it('recovers JSON wrapped in prose or code fences', () => {
    const wrapped = '```json\n{"scoreOutof100":70,"styleDirection":{"title":"casual","summary":""}}\n```';
    expect(parseReport(wrapped).ok).toBe(true);
  });
});
