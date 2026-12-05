import { STORE_IDS } from '@stilindex/core';

/** A look holds at most one piece per category, and there are five categories. */
export const MAX_PIECES = 5;

/** The only shapes a piece id can take: a store product or an owned item. */
export const PIECE_ID = new RegExp(`^(owned|${STORE_IDS.join('|')}):[A-Za-z0-9_-]{1,80}$`);

/** Serialises piece ids for the `pieces` query parameter. */
export function encodePieces(ids: string[]): string {
  return ids.join(',');
}

/**
 * Reads piece ids from the `pieces` query parameter. Anything that is not a
 * well-formed id is dropped, so a hand-edited or stale link can never reach
 * the database with unexpected input.
 */
export function decodePieces(param: string | string[] | undefined): string[] {
  const raw = Array.isArray(param) ? param[0] : param;
  if (!raw) return [];
  const ids = raw
    .split(',')
    .map((id) => id.trim())
    .filter((id) => PIECE_ID.test(id));
  return [...new Set(ids)].slice(0, MAX_PIECES);
}

/** The address of a look made of these pieces. */
export function lookHref(ids: string[]): string {
  return `/look?pieces=${encodeURIComponent(encodePieces(ids))}`;
}
