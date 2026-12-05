import { expect, it } from 'vitest';
import { decodePieces, encodePieces } from './pieces';

it('round-trips ids', () => {
  expect(decodePieces(encodePieces(['zalando:a1', 'owned:9f-2']))).toEqual(['zalando:a1', 'owned:9f-2']);
});

it('drops junk and duplicates', () => {
  expect(decodePieces('zalando:a,zalando:a,evil:<script>,,../etc,hm:b')).toEqual(['zalando:a', 'hm:b']);
  expect(decodePieces(' hm:1 , hm:2 ')).toEqual(['hm:1', 'hm:2']);
});

it('keeps at most five ids', () => {
  expect(decodePieces('hm:1,hm:2,hm:3,hm:4,hm:5,hm:6')).toEqual(['hm:1', 'hm:2', 'hm:3', 'hm:4', 'hm:5']);
});

it('handles a missing or repeated parameter', () => {
  expect(decodePieces(undefined)).toEqual([]);
  expect(decodePieces('')).toEqual([]);
  expect(decodePieces(['hm:1', 'hm:2'])).toEqual(['hm:1']);
});

it('rejects an over-long id', () => {
  expect(decodePieces(`hm:${'x'.repeat(81)}`)).toEqual([]);
});
