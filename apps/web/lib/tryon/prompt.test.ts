import { expect, it } from 'vitest';
import { buildLookPrompt, orderPieces } from './prompt';

const pieces = [
  { category: 'footwear' as const, title: 'Chunky Boots' },
  { category: 'top' as const, title: 'Boxy Tee' },
  { category: 'bottom' as const, title: 'Wide Jeans' },
];

it('orders pieces top to toe, then accessories', () => {
  expect(orderPieces([...pieces, { category: 'accessory' as const, title: 'Bag' }, { category: 'outerwear' as const, title: 'Jacket' }]).map((piece) => piece.category))
    .toEqual(['top', 'outerwear', 'bottom', 'footwear', 'accessory']);
});

it('names the person and every piece by its image position and slot', () => {
  const prompt = buildLookPrompt(orderPieces(pieces));
  expect(prompt).toContain('Image 1 is the person');
  expect(prompt).toContain('Image 2 is the top');
  expect(prompt).toContain('Image 3 is the trousers');
  expect(prompt).toContain('Image 4 is the shoes');
});

it('asks to keep the person as they are and to show the whole body', () => {
  const prompt = buildLookPrompt(orderPieces(pieces)).toLowerCase();
  for (const phrase of ['face', 'body shape', 'skin tone', 'pose', 'feet', 'plain']) expect(prompt).toContain(phrase);
});

it('never mentions product names, brands or prices', () => {
  const prompt = buildLookPrompt(orderPieces(pieces));
  for (const title of ['Chunky Boots', 'Boxy Tee', 'Wide Jeans']) expect(prompt).not.toContain(title);
  expect(prompt).not.toMatch(/\d+\s*kr/);
});
