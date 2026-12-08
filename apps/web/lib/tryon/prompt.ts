import { CATEGORIES, type Category } from '@stilindex/core';

/** How each slot is named to the image model. Product names and brands are never sent. */
export const SLOT_WORDS: Record<Category, string> = {
  top: 'top',
  outerwear: 'jacket or coat',
  bottom: 'trousers',
  footwear: 'shoes',
  accessory: 'accessory',
};

/** What every look prompt asks for, whichever model gets it. */
export const DRESSING_RULES = [
  'Keep the face, body shape, skin tone, hair and pose of the person unchanged.',
  'Show the full body from head to feet, standing, against a plain light background, in even studio light.',
  'Do not add any other clothing, text or logos.',
];

/** Pieces in dressing order: top to toe, then accessories. */
export function orderPieces<T extends { category: Category }>(pieces: T[]): T[] {
  return [...pieces].sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
}

/**
 * The instruction for a multi-image editing model. Image 1 is the person;
 * images 2 onward are the pieces, in the order given. Only slots are named,
 * so the model works from the pictures and nothing in the text can steer it.
 */
export function buildLookPrompt(pieces: { category: Category }[]): string {
  const references = pieces.map((piece, index) => `Image ${index + 2} is the ${SLOT_WORDS[piece.category]}.`).join(' ');
  return [
    'Image 1 is the person.',
    references,
    'Dress the person from image 1 in exactly these items, so each looks like its own image in cut, colour and detail.',
    ...DRESSING_RULES,
  ].join(' ');
}
