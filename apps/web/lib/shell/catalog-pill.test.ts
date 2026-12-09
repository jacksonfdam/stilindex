import { describe, expect, it } from 'vitest';
import { catalogPillState } from './catalog-pill';

describe('catalogPillState', () => {
  it('reports live stores with the Local prefix', () => {
    expect(catalogPillState('live', 5, 7)).toEqual({
      tone: 'ok',
      text: 'Local · 5/7 stores live',
    });
  });

  it('keeps a sample-catalog warning state', () => {
    expect(catalogPillState('sample', 0, 7)).toEqual({
      tone: 'warning',
      text: 'Local · sample catalog',
    });
  });
});
