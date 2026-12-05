import type { StoreId } from '@stilindex/core';
import type { RetailerParser } from '../types';
import { booztParser } from './boozt';
import { carlingsParser } from './carlings';
import { ginatricotParser } from './ginatricot';
import { hmParser } from './hm';
import { kappahlParser } from './kappahl';
import { lindexParser } from './lindex';
import { zalandoParser } from './zalando';

export { makeGenericParser } from './generic';
export { STRUCTURED_PROMPT, STRUCTURED_SCHEMA, needsDiscovery } from './shared';

/** The parser for each store. */
export const PARSERS: Record<StoreId, RetailerParser> = {
  zalando: zalandoParser,
  boozt: booztParser,
  lindex: lindexParser,
  ginatricot: ginatricotParser,
  carlings: carlingsParser,
  kappahl: kappahlParser,
  hm: hmParser,
};
