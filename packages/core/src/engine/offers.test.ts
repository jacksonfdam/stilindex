import { describe, expect, it } from 'vitest';
import { makeOwned, makeProduct, profile } from '../testing/fixtures';
import { buildLook } from './look';
import { attachOffers, findOffers, normalizeTitle } from './offers';

const jeans = makeProduct({
  id: 'zalando:1',
  storeId: 'zalando',
  brand: 'Nordvakt',
  title: 'Wide Jeans Svart',
  priceSEK: 899,
  gtin: '7300000000011',
  fitTags: ['wide-leg'],
  colorTags: ['black'],
  category: 'bottom',
});

describe('normalizeTitle', () => {
  it('ignores case, punctuation, diacritics and colour words', () => {
    expect(normalizeTitle('NORDVAKT', 'Wide jeans – svart')).toBe(normalizeTitle('Nordvakt', 'Wide Jeans Svart'));
    expect(normalizeTitle('Gråzon', 'Hoodie mörkgrå')).toBe('grazon hoodie');
  });
});

describe('findOffers', () => {
  it('matches the same item by GTIN, else by brand and title', () => {
    const offers = findOffers(jeans, [
      jeans,
      makeProduct({ id: 'boozt:9', storeId: 'boozt', brand: 'Other', title: 'Renamed', priceSEK: 949, gtin: '7300000000011', category: 'bottom' }),
      makeProduct({ id: 'carlings:4', storeId: 'carlings', brand: 'NORDVAKT', title: 'Wide jeans – svart', priceSEK: 799, category: 'bottom' }),
    ]);
    expect(offers.map((offer) => [offer.storeId, offer.match])).toEqual([
      ['carlings', 'same'],
      ['boozt', 'same'],
    ]);
  });

  it('falls back to the cheapest similar, cheaper product per store', () => {
    const offers = findOffers(jeans, [
      makeProduct({ id: 'hm:1', storeId: 'hm', title: 'Baggy cargo', priceSEK: 499, category: 'bottom', colorTags: ['black'] }),
      makeProduct({ id: 'hm:2', storeId: 'hm', title: 'Loose jeans', priceSEK: 399, category: 'bottom', fitTags: ['wide-leg'] }),
      makeProduct({ id: 'hm:3', storeId: 'hm', title: 'Pricey jeans', priceSEK: 1500, category: 'bottom', colorTags: ['black'] }),
      makeProduct({ id: 'lindex:1', storeId: 'lindex', title: 'Black tee', priceSEK: 99, category: 'top', colorTags: ['black'] }),
    ]);
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({ storeId: 'hm', match: 'similar', product: { id: 'hm:2' } });
  });

  it('prefers the same item over a cheaper similar one in the same store', () => {
    const offers = findOffers(jeans, [
      makeProduct({ id: 'hm:same', storeId: 'hm', brand: 'Nordvakt', title: 'Wide Jeans Svart', priceSEK: 950, category: 'bottom' }),
      makeProduct({ id: 'hm:cheap', storeId: 'hm', title: 'Loose jeans', priceSEK: 199, category: 'bottom', colorTags: ['black'] }),
    ]);
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({ match: 'same', product: { id: 'hm:same' } });
  });

  it('does not treat two missing GTINs as the same item', () => {
    const noCode = makeProduct({ id: 'zalando:2', brand: 'A', title: 'One', category: 'bottom', priceSEK: 500 });
    const other = makeProduct({ id: 'boozt:2', storeId: 'boozt', brand: 'B', title: 'Two', category: 'bottom', priceSEK: 600 });
    expect(findOffers(noCode, [other])).toEqual([]);
  });

  it('never offers the piece itself or its own store', () => {
    const sibling = makeProduct({ id: 'zalando:2', storeId: 'zalando', category: 'bottom', priceSEK: 100, colorTags: ['black'] });
    expect(findOffers(jeans, [jeans, sibling])).toEqual([]);
  });
});

describe('attachOffers', () => {
  it('attaches offers for product pieces only', () => {
    const look = buildLook(
      {
        bottom: { kind: 'product', item: jeans, locked: false },
        footwear: { kind: 'owned', item: makeOwned({ category: 'footwear' }), locked: true },
      },
      profile,
      'built',
    );
    expect(Object.keys(attachOffers(look, [jeans]).alternatives)).toEqual(['zalando:1']);
  });
});

describe('findOffers with a restricted pool for similar items', () => {
  const excluded = makeProduct({ id: 'hm:skinny', storeId: 'hm', title: 'Skinny Jeans', priceSEK: 199, category: 'bottom', colorTags: ['black'] });
  const allowed = makeProduct({ id: 'hm:loose', storeId: 'hm', title: 'Loose Jeans', priceSEK: 499, category: 'bottom', colorTags: ['black'] });

  it('offers similar items only from the pool it is given', () => {
    const offers = findOffers(jeans, [excluded, allowed], [allowed]);
    expect(offers.map((offer) => offer.product.id)).toEqual(['hm:loose']);
  });

  it('offers nothing similar from a store whose only match is outside the pool', () => {
    expect(findOffers(jeans, [excluded], [])).toEqual([]);
  });

  it('still finds the same item anywhere in the catalog', () => {
    const sameElsewhere = makeProduct({ id: 'boozt:same', storeId: 'boozt', brand: 'Nordvakt', title: 'Wide Jeans Svart', priceSEK: 950, category: 'bottom' });
    expect(findOffers(jeans, [sameElsewhere], [])).toMatchObject([{ match: 'same', product: { id: 'boozt:same' } }]);
  });
});
