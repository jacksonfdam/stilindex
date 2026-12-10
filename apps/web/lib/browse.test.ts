import { makeProduct, profile } from '@stilindex/core/testing';
import { describe, expect, it } from 'vitest';
import { browseRows, parseBrowseQuery } from './browse';

describe('parseBrowseQuery', () => {
  it('falls back to defaults on bad input', () => {
    expect(parseBrowseQuery({ store: 'amazon', max: '-5', fit: 'x' })).toEqual({ fit: 'all' });
    expect(parseBrowseQuery({ store: ['hm', 'boozt'], max: 'abc' })).toEqual({ fit: 'all' });
    expect(parseBrowseQuery({ max: '1e99' })).toEqual({ fit: 'all' });
    expect(parseBrowseQuery({})).toEqual({ fit: 'all' });
  });

  it('accepts a store, a price ceiling and the profile filter', () => {
    expect(parseBrowseQuery({ store: 'hm', max: '500', fit: 'profile' })).toEqual({ store: 'hm', max: 500, fit: 'profile' });
  });

  it('ignores an empty price field', () => {
    expect(parseBrowseQuery({ max: '' })).toEqual({ fit: 'all' });
  });
});

describe('browseRows', () => {
  it('groups by category in display order and omits empty rows', () => {
    const rows = browseRows(
      [makeProduct({ id: 'zalando:f', category: 'footwear' }), makeProduct({ id: 'zalando:t', category: 'top' })],
      profile,
      { fit: 'all' },
    );
    expect(rows.map((row) => row.category)).toEqual(['top', 'footwear']);
  });

  it('filters by store and price', () => {
    const items = [
      makeProduct({ id: 'hm:a', storeId: 'hm', category: 'bottom', title: 'Wide jeans', priceSEK: 400 }),
      makeProduct({ id: 'hm:b', storeId: 'hm', category: 'bottom', title: 'Skinny jeans', priceSEK: 300 }),
      makeProduct({ id: 'boozt:c', storeId: 'boozt', category: 'bottom', title: 'Cargo', priceSEK: 200 }),
    ];
    expect(browseRows(items, profile, { fit: 'all', store: 'hm', max: 350 })[0]?.items.map((i) => i.id)).toEqual(['hm:b']);
    expect(browseRows(items, profile, { fit: 'all', max: 100 })).toEqual([]);
  });

  it('always hides the other department, even when not matching the profile', () => {
    const items = [
      makeProduct({ id: 'hm:men', category: 'top', department: 'men' }),
      makeProduct({ id: 'hm:women', category: 'top', department: 'women' }),
      makeProduct({ id: 'hm:all', category: 'top', department: 'all' }),
    ];
    // `profile` is a men profile: the women item never shows, the shared one does.
    expect(browseRows(items, profile, { fit: 'all' })[0]?.items.map((i) => i.id).sort()).toEqual(['hm:all', 'hm:men']);
  });

  it('always hides out-of-stock items', () => {
    const items = [
      makeProduct({ id: 'hm:in', category: 'top', inStock: true }),
      makeProduct({ id: 'hm:out', category: 'top', inStock: false }),
    ];
    expect(browseRows(items, profile, { fit: 'all' })[0]?.items.map((i) => i.id)).toEqual(['hm:in']);
  });

  it('can apply the profile exclusions', () => {
    const items = [
      makeProduct({ id: 'hm:a', storeId: 'hm', category: 'bottom', title: 'Wide jeans', priceSEK: 400 }),
      makeProduct({ id: 'hm:b', storeId: 'hm', category: 'bottom', title: 'Skinny jeans', priceSEK: 300 }),
    ];
    expect(browseRows(items, profile, { fit: 'profile' })[0]?.items.map((i) => i.id)).toEqual(['hm:a']);
  });

  it('puts better matches first, cheaper first among equals', () => {
    const items = [
      makeProduct({ id: 'hm:off', category: 'top', colorTags: ['pink'], priceSEK: 100 }),
      makeProduct({ id: 'hm:dear', category: 'top', colorTags: ['black'], priceSEK: 500 }),
      makeProduct({ id: 'hm:cheap', category: 'top', colorTags: ['black'], priceSEK: 300 }),
    ];
    expect(browseRows(items, profile, { fit: 'all' })[0]?.items.map((i) => i.id)).toEqual(['hm:cheap', 'hm:dear', 'hm:off']);
  });

  it('caps a row at 24 items', () => {
    const many = Array.from({ length: 40 }, (_, i) => makeProduct({ id: `hm:t${i}`, category: 'top' }));
    expect(browseRows(many, profile, { fit: 'all' })[0]?.items).toHaveLength(24);
  });
});
