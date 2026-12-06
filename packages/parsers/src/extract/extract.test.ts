import { describe, expect, it } from 'vitest';
import { discoverListingUrls } from './discover';
import { productsFromDom } from './dom';
import { productsFromEmbeddedJson, readAssignedJson, readScriptJson } from './embedded';
import { detailFromJsonLd, productsFromJsonLd, readJsonLd } from './jsonld';
import { nextPageFromLinks } from './pagination';

const ld = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
const product = (name: string, price: string, extra: object = {}) => ({
  '@type': 'Product', name, image: [`https://img.example/${name}.jpg`], url: `/p/${name}`,
  offers: { '@type': 'Offer', price, priceCurrency: 'SEK' }, ...extra,
});

describe('JSON-LD', () => {
  it('reads good blocks, flattens @graph and skips a broken block', () => {
    const html = `${ld({ '@graph': [{ '@type': 'WebSite' }, { '@type': 'BreadcrumbList' }] })}<script type="application/ld+json">{broken</script>${ld({ '@type': 'Organization' })}`;
    expect(readJsonLd(html).map((node) => (node as { '@type': string })['@type'])).toEqual(['WebSite', 'BreadcrumbList', 'Organization']);
  });

  it('lists products from an ItemList and from stand-alone Product nodes', () => {
    const html = ld({ '@type': 'ItemList', itemListElement: [{ '@type': 'ListItem', position: 1, item: product('Jeans', '299.00') }] })
      + ld(product('Tee', '99', { brand: { '@type': 'Brand', name: 'Nordvakt' }, sku: 'T1', gtin13: '7300000000011' }));
    expect(productsFromJsonLd(html)).toMatchObject([
      { title: 'Jeans', priceSEK: 299, url: '/p/Jeans', imageUrl: 'https://img.example/Jeans.jpg', brand: null },
      { title: 'Tee', priceSEK: 99, brand: 'Nordvakt', sku: 'T1', gtin: '7300000000011' },
    ]);
  });

  it('ignores prices in another currency and list items that are only links', () => {
    const html = ld({ '@type': 'ItemList', itemListElement: [
      { '@type': 'ListItem', position: 1, url: 'https://www.ginatricot.com/se/p/1' },
      { '@type': 'ListItem', position: 2, item: product('Euro', '29.00', { offers: { price: '29.00', priceCurrency: 'EUR' } }) },
    ] });
    expect(productsFromJsonLd(html)).toEqual([]);
  });

  it('reads product details', () => {
    const html = ld(product('Jeans', '299', { gtin13: '7300000000011', offers: { price: '299', priceCurrency: 'SEK', availability: 'https://schema.org/OutOfStock' } }));
    expect(detailFromJsonLd(html)).toEqual({ gtin: '7300000000011', inStock: false, sizes: null });
    expect(detailFromJsonLd('<html></html>')).toEqual({ gtin: null, inStock: null, sizes: null });
  });
});

describe('embedded JSON', () => {
  it('reads a JSON script by id', () => {
    expect(readScriptJson('<script id="__NEXT_DATA__" type="application/json">{"a":{"b":1}}</script>', '__NEXT_DATA__')).toEqual({ a: { b: 1 } });
    expect(readScriptJson('<script id="__NEXT_DATA__">{broken</script>', '__NEXT_DATA__')).toBeNull();
    expect(readScriptJson('<html></html>', '__NEXT_DATA__')).toBeNull();
  });

  it('reads an object assigned to a window variable, braces in strings and trailing code included', () => {
    const html = '<script>window.OTHER = {"x":1}; window.CURRENT_PAGE = {"products":[{"name":"a } b \\" {"}],"n":2}; window.AFTER = function(){ return {}; };</script>';
    expect(readAssignedJson(html, 'CURRENT_PAGE')).toEqual({ products: [{ name: 'a } b " {' }], n: 2 });
    expect(readAssignedJson(html, 'MISSING')).toBeNull();
    expect(readAssignedJson('<script>window.CURRENT_PAGE = {"a": </script>', 'CURRENT_PAGE')).toBeNull();
  });

  it('finds the product array inside any JSON shape', () => {
    const items = [1, 2, 3, 4].map((n) => ({ displayName: `Jeans ${n}`, brandName: 'Nordvakt', url: `/p/${n}`, code: `K${n}`, price: { current: { inclVat: 100 * n } }, images: [{ url: `/img/${n}.jpg` }] }));
    const value = { props: { nav: [{ name: 'Men', url: '/men' }], page: { list: { items } } } };
    expect(productsFromEmbeddedJson(value)).toMatchObject([
      { title: 'Jeans 1', brand: 'Nordvakt', url: '/p/1', sku: 'K1', priceSEK: 100, imageUrl: '/img/1.jpg' },
      { title: 'Jeans 2' }, { title: 'Jeans 3' }, { title: 'Jeans 4', priceSEK: 400 },
    ]);
    expect(productsFromEmbeddedJson({ nothing: [1, 2, 3] })).toEqual([]);
    expect(productsFromEmbeddedJson(null)).toEqual([]);
  });
});

describe('DOM fallback', () => {
  it('reads links that hold an image and sit beside a price', () => {
    const card = (n: number) => `<article><a href="/p/${n}"><img src="/img/${n}.jpg" alt="Jeans ${n}"></a><span>${n}99 kr</span></article>`;
    const html = `<nav><a href="/men"><img src="/logo.png" alt="Home"></a></nav>${card(1)}${card(2)}${card(1)}`;
    expect(productsFromDom(html)).toMatchObject([
      { title: 'Jeans 1', url: '/p/1', imageUrl: '/img/1.jpg', priceText: '199 kr' },
      { title: 'Jeans 2', url: '/p/2', priceText: '299 kr' },
    ]);
  });

  // Some stores describe the photo in the image's alt text ("Young man wearing…"); the card's own name is the title.
  const PHOTO = 'Young man with curly hair wearing a black sweatshirt with a half zip and matching trousers';

  it('takes the name from a heading in the card, not the photo description', () => {
    const html = `<article><a href="/p/1"><img src="/img/1.jpg" alt="${PHOTO}"><h3><span>Nordvakt</span><span>Half-zip sweatshirt</span></h3></a><span>1 121 kr</span></article>`;
    expect(productsFromDom(html)).toMatchObject([{ title: 'Nordvakt Half-zip sweatshirt', priceText: '1 121 kr' }]);
  });

  it('takes the name from the card text, without the price or a discount badge, when there is no heading', () => {
    const html = `<article><a href="/p/2"><img src="/img/2.jpg" alt="${PHOTO}"><p>Asfalt Studio</p><p>Wide-leg trousers</p></a><p>-30%</p><p>799 kr</p></article>`;
    expect(productsFromDom(html)).toMatchObject([{ title: 'Asfalt Studio Wide-leg trousers', priceText: '799 kr' }]);
  });
});

describe('discovering category pages', () => {
  const html = `
    <a href="/sv-se/herr/jeans">Jeans</a>
    <a href="/sv-se/dam/jeans">Jeans</a>
    <a href="/sv-se/herr/jeans/slim">Slim jeans</a>
    <a href="/sv-se/herr/byxor">Byxor</a>
    <a href="https://evil.example/herr/jeans">Jeans</a>
    <a href="javascript:void(0)">Jeans herr</a>
    <a href="/sv-se/herr/t-shirts--piketrojor">T-shirts</a>
    <a href="/sv-se/menu/jeans">Menu jeans</a>`;

  it('prefers the asked department and stays on the store’s host', () => {
    expect(discoverListingUrls(html, 'https://www.kappahl.com/sv-se', 'kappahl', 'men', 'bottom')).toEqual([
      'https://www.kappahl.com/sv-se/herr/byxor',
      'https://www.kappahl.com/sv-se/herr/jeans',
    ]);
    expect(discoverListingUrls(html, 'https://www.kappahl.com/sv-se', 'kappahl', 'women', 'bottom')).toEqual(['https://www.kappahl.com/sv-se/dam/jeans']);
    expect(discoverListingUrls(html, 'https://www.kappahl.com/sv-se', 'kappahl', 'men', 'top')).toEqual(['https://www.kappahl.com/sv-se/herr/t-shirts--piketrojor']);
    expect(discoverListingUrls(html, 'https://www.kappahl.com/sv-se', 'kappahl', 'men', 'footwear')).toEqual([]);
  });
});

describe('paging', () => {
  it('follows rel=next, resolving it against the current page', () => {
    expect(nextPageFromLinks('<link rel="next" href="?page=2">', 'https://www.kappahl.com/sv-se/herr/jeans')).toBe('https://www.kappahl.com/sv-se/herr/jeans?page=2');
    expect(nextPageFromLinks('<a rel="next" href="/sv-se/herr/jeans/2">Next</a>', 'https://www.kappahl.com/sv-se/herr/jeans')).toBe('https://www.kappahl.com/sv-se/herr/jeans/2');
    expect(nextPageFromLinks('<a href="/x">Next</a>', 'https://www.kappahl.com/sv-se/herr/jeans')).toBeNull();
  });
});

describe('discovering category pages on a single-department store', () => {
  // A womenswear-only store never says "dam" in its links.
  const html = `
    <a href="/se/klader/jeans">Jeans</a>
    <a href="/se/klader/byxor/vida-byxor">Vida byxor</a>
    <a href="/se/klader/jackor">Jackor</a>
    <a href="/se/skor">Skor</a>`;

  it('takes category links without a department word when no link on the page has one', () => {
    expect(discoverListingUrls(html, 'https://www.ginatricot.com/se', 'ginatricot', 'women', 'bottom')).toEqual([
      'https://www.ginatricot.com/se/klader/jeans',
      'https://www.ginatricot.com/se/klader/byxor/vida-byxor',
    ]);
    expect(discoverListingUrls(html, 'https://www.ginatricot.com/se', 'ginatricot', 'women', 'footwear')).toEqual(['https://www.ginatricot.com/se/skor']);
  });

  it('still keeps to the asked department on a store whose links name departments', () => {
    const mixed = `${html}<a href="/se/herr/jeans">Jeans</a>`;
    expect(discoverListingUrls(mixed, 'https://www.ginatricot.com/se', 'ginatricot', 'women', 'bottom')).toEqual([]);
  });
});

describe('product details with size variants', () => {
  it('lists only the sizes a page says are in stock', () => {
    const variant = (size: string, availability?: string) => ({ '@type': 'Product', size, ...(availability ? { offers: { availability } } : {}) });
    const html = ld({ '@type': 'ProductGroup', hasVariant: [], '@id': 'g' }) + ld({
      '@type': 'Product', name: 'Jeans', offers: { price: '599', priceCurrency: 'SEK', availability: 'https://schema.org/InStock' },
      hasVariant: [variant('30/32', 'https://schema.org/InStock'), variant('32/32', 'https://schema.org/OutOfStock'), variant('34/32', 'https://schema.org/InStock')],
    });
    expect(detailFromJsonLd(html)).toMatchObject({ sizes: ['30/32', '34/32'], inStock: true });
  });

  it('claims no sizes when the variants do not say whether they are in stock', () => {
    const html = ld({ '@type': 'Product', name: 'Jeans', offers: { price: '599', priceCurrency: 'SEK' }, hasVariant: [{ '@type': 'Product', size: 'M' }] });
    expect(detailFromJsonLd(html).sizes).toBeNull();
  });
});
