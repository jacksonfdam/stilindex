import { describe, expect, it } from 'vitest';
import { formatSek } from './format';

describe('formatSek', () => {
  it('groups thousands with a no-break space, the Swedish way', () => {
    expect(formatSek(1299)).toBe('1 299 kr');
    expect(formatSek(12450)).toBe('12 450 kr');
  });

  it('leaves small amounts and zero alone', () => {
    expect(formatSek(349)).toBe('349 kr');
    expect(formatSek(0)).toBe('0 kr');
  });
});
