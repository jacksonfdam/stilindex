import type { StoreId } from '@stilindex/core';
import type { RetailerParser } from '../types';
import { booztParser } from './boozt';
import { brothersParser } from './brothers';
import { carlingsParser } from './carlings';
import { dressmannParser } from './dressmann';
import { ginatricotParser } from './ginatricot';
import { hmParser } from './hm';
import { jackjonesParser } from './jackjones';
import { kappahlParser } from './kappahl';
import { lindexParser } from './lindex';
import { uniqloParser } from './uniqlo';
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
  dressmann: dressmannParser,
  brothers: brothersParser,
  jackjones: jackjonesParser,
  uniqlo: uniqloParser,
};
