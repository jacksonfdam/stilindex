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
});
