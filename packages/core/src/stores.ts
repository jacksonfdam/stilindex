import type { StoreId } from './schema';

export interface StoreInfo {
  id: StoreId;
  name: string;
  /** Entry point of the Swedish storefront. */
  homeUrl: string;
  /** Hosts a crawl of this store is allowed to request. */
  hosts: string[];
  /** Path to the monogram drawn for this project. */
  monogram: string;
}

const store = (id: StoreId, name: string, homeUrl: string, hosts: string[]): StoreInfo => ({
  id,
  name,
  homeUrl,
  hosts,
  monogram: `/monograms/${id}.svg`,
});

export const STORES: Record<StoreId, StoreInfo> = {
  zalando: store('zalando', 'Zalando', 'https://www.zalando.se/man-home/', ['www.zalando.se']),
  boozt: store('boozt', 'Boozt', 'https://www.boozt.com/se/en', ['www.boozt.com']),
  lindex: store('lindex', 'Lindex', 'https://www.lindex.com/se', ['www.lindex.com']),
  ginatricot: store('ginatricot', 'Gina Tricot', 'https://www.ginatricot.com/se', ['www.ginatricot.com']),
  carlings: store('carlings', 'Carlings', 'https://carlings.com/se', ['carlings.com', 'www.carlings.com']),
  kappahl: store('kappahl', 'Kappahl', 'https://www.kappahl.com/sv-se', ['www.kappahl.com']),
  // The entry URL for H&M was not given in the brief; the crawl plan confirms it against the live site.
  hm: store('hm', 'H&M', 'https://www2.hm.com/sv_se/', ['www2.hm.com', 'www.hm.com']),
  dressmann: store('dressmann', 'Dressmann', 'https://dressmann.com/sv/', ['dressmann.com', 'www.dressmann.com']),
  brothers: store('brothers', 'Brothers', 'https://www.brothers.se/', ['www.brothers.se', 'brothers.se']),
  jackjones: store('jackjones', 'Jack & Jones', 'https://www.jackjones.com/sv-se/', ['www.jackjones.com', 'jackjones.com']),
  uniqlo: store('uniqlo', 'Uniqlo', 'https://www.uniqlo.com/se/en/', ['www.uniqlo.com', 'uniqlo.com']),
};
