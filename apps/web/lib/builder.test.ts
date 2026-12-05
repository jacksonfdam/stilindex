import { describe, expect, it } from 'vitest';
import { makeOwned, makeProduct } from '@stilindex/core/testing';
import { BUILDER_STORAGE_KEY, builderReducer, builderTotal, loadBuilder, saveBuilder, slotFromPiece, type BuilderSlot, type BuilderState } from './builder';

const slot = (id: string, priceSEK: number): BuilderSlot => ({ id, priceSEK, label: id, storeName: 'H&M', sample: false, locked: true });
const empty: BuilderState = { slots: {} };

describe('builderReducer', () => {
  it('adds pieces and totals them', () => {
    let state = builderReducer(empty, { type: 'add', category: 'top', slot: slot('hm:1', 299) });
    state = builderReducer(state, { type: 'add', category: 'bottom', slot: slot('zalando:2', 899) });
    expect(builderTotal(state)).toBe(1198);
  });

  it('replaces the piece already in a slot', () => {
    let state = builderReducer(empty, { type: 'add', category: 'top', slot: slot('hm:1', 299) });
    state = builderReducer(state, { type: 'add', category: 'top', slot: slot('boozt:3', 199) });
    expect(state.slots.top?.id).toBe('boozt:3');
    expect(builderTotal(state)).toBe(199);
  });

  it('toggles a lock, removes a piece and clears', () => {
    let state = builderReducer(empty, { type: 'add', category: 'top', slot: slot('hm:1', 299) });
    state = builderReducer(state, { type: 'toggleLock', category: 'top' });
    expect(state.slots.top?.locked).toBe(false);
    expect(builderReducer(state, { type: 'remove', category: 'top' }).slots.top).toBeUndefined();
    expect(builderReducer(state, { type: 'clear' })).toEqual(empty);
  });

  it('ignores a lock toggle or removal on an empty slot', () => {
    expect(builderReducer(empty, { type: 'toggleLock', category: 'top' })).toEqual(empty);
    expect(builderReducer(empty, { type: 'remove', category: 'top' })).toEqual(empty);
  });

  it('replaces every slot at once', () => {
    const slots = { footwear: slot('carlings:9', 1499) };
    expect(builderReducer({ slots: { top: slot('hm:1', 1) } }, { type: 'replace', slots })).toEqual({ slots });
  });

  it('does not mutate the previous state', () => {
    const before: BuilderState = { slots: {} };
    builderReducer(before, { type: 'add', category: 'top', slot: slot('hm:1', 1) });
    expect(before).toEqual({ slots: {} });
  });
});

describe('builder storage', () => {
  it('round-trips through storage', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    const state: BuilderState = { slots: { top: slot('hm:1', 299) } };
    saveBuilder(storage, state);
    expect(store.has(BUILDER_STORAGE_KEY)).toBe(true);
    expect(loadBuilder(storage)).toEqual(state);
  });

  it('survives missing, throwing and corrupt storage', () => {
    expect(loadBuilder(null)).toEqual(empty);
    expect(loadBuilder({ getItem: () => null })).toEqual(empty);
    expect(loadBuilder({ getItem: () => { throw new Error('denied'); } })).toEqual(empty);
    expect(loadBuilder({ getItem: () => '{broken' })).toEqual(empty);
    expect(loadBuilder({ getItem: () => '{"slots":{"hat":{"id":1}}}' })).toEqual(empty);
    expect(loadBuilder({ getItem: () => '{"slots":{"top":{"id":"evil:<script>","priceSEK":1,"label":"x","storeName":null,"locked":true}}}' })).toEqual(empty);
    expect(() => saveBuilder({ setItem: () => { throw new Error('quota'); } }, empty)).not.toThrow();
    expect(() => saveBuilder(null, empty)).not.toThrow();
  });
});

describe('slotFromPiece', () => {
  it('carries the sample mark so the tray can label sample prices', () => {
    const sample = slotFromPiece({ kind: 'product', item: makeProduct({ source: 'sample' }), locked: false }, true);
    const crawled = slotFromPiece({ kind: 'product', item: makeProduct({ source: 'crawl' }), locked: false }, true);
    const owned = slotFromPiece({ kind: 'owned', item: makeOwned(), locked: true }, true);
    expect([sample.sample, crawled.sample, owned.sample]).toEqual([true, false, false]);
  });
});
