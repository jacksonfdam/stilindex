import { CATEGORIES, CategorySchema, type Category, type LookPiece, type OutfitLook } from '@stilindex/core';
import { z } from 'zod';
import { PIECE_ID } from './pieces';

/** Where the look being built is remembered in this browser. */
export const BUILDER_STORAGE_KEY = 'stilindex.builder.v1';

const BuilderSlotSchema = z.object({
  id: z.string().regex(PIECE_ID),
  /** 0 for a piece the user owns. */
  priceSEK: z.number().nonnegative(),
  label: z.string().max(200),
  /** Null for a piece the user owns. */
  storeName: z.string().max(60).nullable(),
  /** True for bundled sample data, so its price is never shown as a real offer. */
  sample: z.boolean(),
  /** A locked piece stays when the look is completed; an unlocked one may be replaced. */
  locked: z.boolean(),
});
export type BuilderSlot = z.infer<typeof BuilderSlotSchema>;

const BuilderStateSchema = z.object({ slots: z.partialRecord(CategorySchema, BuilderSlotSchema) });
export type BuilderState = z.infer<typeof BuilderStateSchema>;

export type BuilderAction =
  | { type: 'add'; category: Category; slot: BuilderSlot }
  | { type: 'remove'; category: Category }
  | { type: 'toggleLock'; category: Category }
  | { type: 'replace'; slots: BuilderState['slots'] }
  | { type: 'clear' };

export const EMPTY_BUILDER: BuilderState = { slots: {} };

/** The look under construction. One piece per category; adding to a filled slot replaces it. */
export function builderReducer(state: BuilderState, action: BuilderAction): BuilderState {
  switch (action.type) {
    case 'add':
      return { slots: { ...state.slots, [action.category]: action.slot } };
    case 'remove': {
      if (!state.slots[action.category]) return state;
      const slots = { ...state.slots };
      delete slots[action.category];
      return { slots };
    }
    case 'toggleLock': {
      const current = state.slots[action.category];
      if (!current) return state;
      return { slots: { ...state.slots, [action.category]: { ...current, locked: !current.locked } } };
    }
    case 'replace':
      return { slots: action.slots };
    case 'clear':
      return EMPTY_BUILDER;
  }
}

/** The filled slots in display order. */
export function builderPieces(state: BuilderState): { category: Category; slot: BuilderSlot }[] {
  return CATEGORIES.flatMap((category) => {
    const slot = state.slots[category];
    return slot ? [{ category, slot }] : [];
  });
}

export const builderTotal = (state: BuilderState): number =>
  builderPieces(state).reduce((sum, { slot }) => sum + slot.priceSEK, 0);

/** Converts one piece of a look into a builder slot. */
export function slotFromPiece(piece: LookPiece, locked: boolean): BuilderSlot {
  return piece.kind === 'product'
    ? {
        id: piece.item.id,
        priceSEK: piece.item.priceSEK,
        label: piece.item.title,
        storeName: piece.item.storeName,
        sample: piece.item.source === 'sample',
        locked,
      }
    : { id: piece.item.id, priceSEK: 0, label: piece.item.title, storeName: null, sample: false, locked: true };
}

/** Loads a whole look into the builder, keeping each piece's own lock. */
export function slotsFromLook(look: OutfitLook, lockAll = false): BuilderState['slots'] {
  const slots: BuilderState['slots'] = {};
  for (const category of CATEGORIES) {
    const piece = look.pieces[category];
    if (piece) slots[category] = slotFromPiece(piece, lockAll || piece.locked);
  }
  return slots;
}

/**
 * Reads the saved look. Storage can be missing, blocked or hold anything, so
 * every failure simply means starting with an empty look.
 */
export function loadBuilder(storage: Pick<Storage, 'getItem'> | null): BuilderState {
  try {
    const raw = storage?.getItem(BUILDER_STORAGE_KEY);
    if (!raw) return EMPTY_BUILDER;
    const parsed = BuilderStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : EMPTY_BUILDER;
  } catch {
    return EMPTY_BUILDER;
  }
}

/** Remembers the look. A failure to save is not worth interrupting the user for. */
export function saveBuilder(storage: Pick<Storage, 'setItem'> | null, state: BuilderState): void {
  try {
    storage?.setItem(BUILDER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private windows and full or blocked storage land here; the look still works for this visit.
  }
}
