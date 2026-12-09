import { describe, expect, it } from 'vitest';
import { segmentForCategory } from './segment';

describe('segmentForCategory', () => {
  it('maps tops and outerwear to the upper band', () => {
    expect(segmentForCategory('top')).toBe('upper');
    expect(segmentForCategory('outerwear')).toBe('upper');
  });

  it('maps bottoms to the lower band', () => {
    expect(segmentForCategory('bottom')).toBe('lower');
  });

  it('leaves footwear and accessories unsegmented', () => {
    expect(segmentForCategory('footwear')).toBeUndefined();
    expect(segmentForCategory('accessory')).toBeUndefined();
  });
});
