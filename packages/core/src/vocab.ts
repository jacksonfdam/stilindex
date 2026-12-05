import type { Category } from './schema';

/**
 * Canonical tag vocabularies, each mapped to the Swedish and English words
 * that signal it in product text. Keywords are written the way stores write
 * them; matching normalises case, diacritics and hyphens.
 */

export const COLOR_KEYWORDS = {
  black: ['black', 'svart', 'svarta'],
  charcoal: ['charcoal', 'antracit', 'anthracite'],
  'dark grey': ['dark grey', 'dark gray', 'mörkgrå', 'mörk grå'],
  grey: ['grey', 'gray', 'grå', 'gråa'],
  white: ['white', 'vit', 'vita'],
  'off-white': ['off-white', 'offwhite', 'benvit', 'cream', 'creme'],
  navy: ['navy', 'marinblå', 'marin'],
  blue: ['blue', 'blå', 'blått'],
  green: ['green', 'grön', 'gröna'],
  olive: ['olive', 'oliv', 'khaki'],
  brown: ['brown', 'brun', 'bruna'],
  beige: ['beige', 'sand'],
  red: ['red', 'röd', 'röda'],
  purple: ['purple', 'lila'],
  pink: ['pink', 'rosa'],
  yellow: ['yellow', 'gul', 'gula'],
  orange: ['orange'],
  silver: ['silver'],
} as const satisfies Record<string, readonly string[]>;

export const FIT_KEYWORDS = {
  'wide-leg': ['wide-leg', 'wide', 'vida', 'vid'],
  baggy: ['baggy'],
  loose: ['loose', 'loose fit', 'ledig'],
  straight: ['straight', 'rak', 'raka'],
  slim: ['slim', 'slim fit', 'smal'],
  skinny: ['skinny'],
  oversized: ['oversized', 'oversize'],
  boxy: ['boxy', 'boxig'],
  regular: ['regular', 'regular fit'],
  cropped: ['cropped', 'croppad'],
  relaxed: ['relaxed', 'avslappnad'],
} as const satisfies Record<string, readonly string[]>;

// The Swedish "rock" (a coat) collides with the style tag and is read as the style.
export const STYLE_KEYWORDS = {
  rock: ['rock', 'rocker'],
  punk: ['punk'],
  'post-punk': ['post-punk', 'postpunk'],
  'dark streetwear': ['dark streetwear'],
  techwear: ['techwear', 'tech wear', 'technical'],
  'minimalist rave': ['rave'],
  'anime-inspired': ['anime'],
  workwear: ['workwear', 'work wear'],
  minimalist: ['minimalist', 'minimal'],
  grunge: ['grunge'],
  skate: ['skate', 'skater'],
  utility: ['utility', 'cargo'],
} as const satisfies Record<string, readonly string[]>;

export const COLOR_VOCAB: string[] = Object.keys(COLOR_KEYWORDS);
export const FIT_VOCAB: string[] = Object.keys(FIT_KEYWORDS);
export const STYLE_VOCAB: string[] = Object.keys(STYLE_KEYWORDS);

/**
 * Garment words per category. A word of five letters or more also matches as
 * the ending of a compound ("bomberjacka"); shorter words must stand alone.
 */
export const CATEGORY_KEYWORDS: Record<Category, readonly string[]> = {
  top: [
    'hoodie', 'skjorta', 'tröja', 'shirt', 'knit', 'tee', 'sweatshirt', 'sweater', 'linne', 'tank',
    'topp', 'top', 'polo', 'cardigan', 'longsleeve', 'blus', 'blouse', 'jumper', 'crewneck',
  ],
  outerwear: ['jacka', 'kappa', 'coat', 'jacket', 'parka', 'blazer', 'kavaj', 'anorak', 'bomber'],
  bottom: [
    'jeans', 'byxor', 'byxa', 'cargo', 'chinos', 'trousers', 'pants', 'shorts', 'kjol', 'skirt',
    'joggers', 'sweatpants', 'leggings',
  ],
  footwear: [
    'kängor', 'känga', 'boots', 'boot', 'sneakers', 'sneaker', 'skor', 'sko', 'shoes', 'loafers',
    'sandaler', 'sandals', 'stövlar', 'trainers',
  ],
  accessory: [
    'väska', 'mössa', 'bälte', 'bag', 'beanie', 'belt', 'keps', 'cap', 'scarf', 'halsduk',
    'solglasögon', 'sunglasses', 'necklace', 'wallet', 'plånbok', 'handskar', 'gloves', 'strumpor',
    'socks', 'hatt', 'hat',
  ],
};
