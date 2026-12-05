import type { Category, StyleProfileInput } from './schema';

/** Slots every suggested look must fill. */
export const REQUIRED_SLOTS: readonly Category[] = ['top', 'bottom', 'footwear'];

/** Slots added when the budget allows. */
export const OPTIONAL_SLOTS: readonly Category[] = ['outerwear', 'accessory'];

/** The example profile a fresh install starts with. */
export const DEFAULT_PROFILE: StyleProfileInput = {
  name: 'Dark streetwear',
  department: 'men',
  age: null,
  heightCm: null,
  weightKg: null,
  proportions: '',
  trouserCuts: ['wide-leg', 'baggy', 'loose'],
  topFits: ['oversized', 'boxy'],
  styleTags: ['rock', 'punk', 'post-punk', 'dark streetwear', 'techwear', 'minimalist rave', 'anime-inspired'],
  palette: ['black', 'charcoal', 'dark grey'],
  exclusions: ['band tees', 'large logos', 'skinny jeans'],
  budgetMinSEK: 2000,
  budgetMaxSEK: 4500,
};
