// Presentation groupings for the onboarding quiz, built on the canonical
// vocabularies in @stilindex/core so every option emits a real product tag.

/** Style tags grouped into labelled buckets; each STYLE_VOCAB tag appears once. */
export const STYLE_GROUPS: { label: string; tags: string[] }[] = [
  { label: 'Street & dark', tags: ['dark streetwear', 'techwear', 'minimalist rave'] },
  { label: 'Rock & grunge', tags: ['rock', 'punk', 'post-punk', 'grunge'] },
  { label: 'Minimal & utility', tags: ['minimalist', 'workwear', 'utility'] },
  { label: 'Skate & culture', tags: ['skate', 'anime-inspired'] },
];

/** A swatch per colour tag. */
export const COLOR_OPTIONS: { tag: string; hex: string }[] = [
  { tag: 'black', hex: '#1c1c1f' },
  { tag: 'charcoal', hex: '#3a3a40' },
  { tag: 'dark grey', hex: '#55555c' },
  { tag: 'grey', hex: '#8a8a90' },
  { tag: 'white', hex: '#ececec' },
  { tag: 'off-white', hex: '#f3efe6' },
  { tag: 'navy', hex: '#2a3450' },
  { tag: 'blue', hex: '#4a6fa5' },
  { tag: 'green', hex: '#3f6b4a' },
  { tag: 'olive', hex: '#6b6b3a' },
  { tag: 'brown', hex: '#6b4b33' },
  { tag: 'beige', hex: '#cbb994' },
  { tag: 'red', hex: '#a23b3b' },
  { tag: 'purple', hex: '#6b4a8a' },
  { tag: 'pink', hex: '#c98aa6' },
  { tag: 'yellow', hex: '#c9b24a' },
  { tag: 'orange', hex: '#c97a3b' },
  { tag: 'silver', hex: '#c4c4cc' },
];

/** Fits offered for tops/outerwear. */
export const TOP_FIT_OPTIONS: string[] = ['oversized', 'boxy', 'regular', 'slim', 'cropped', 'relaxed', 'loose'];

/** Cuts offered for trousers. */
export const TROUSER_FIT_OPTIONS: string[] = ['wide-leg', 'baggy', 'loose', 'straight', 'slim', 'skinny', 'relaxed', 'regular'];

/** Quick dealbreaker toggles, each mapping to an exclusion phrase. */
export const DEALBREAKER_PRESETS: { label: string; phrase: string }[] = [
  { label: 'No skinny jeans', phrase: 'skinny jeans' },
  { label: 'No large logos', phrase: 'large logos' },
  { label: 'No band tees', phrase: 'band tees' },
  { label: 'No bright colours', phrase: 'bright colours' },
  { label: 'No cropped tops', phrase: 'cropped tops' },
];
