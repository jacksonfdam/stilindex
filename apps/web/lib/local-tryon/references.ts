import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Category } from '@stilindex/core';
import sharp from 'sharp';
import { DRESSING_RULES, orderPieces, SLOT_WORDS } from '@/lib/tryon/prompt';

/** A piece's picture, already downloaded or read from disk. */
export interface RefPiece {
  category: Category;
  bytes: Uint8Array;
}

/** FLUX.2 [klein] takes up to four reference images; the person is always one of them. */
const MAX_SEPARATE_PIECES = 3;
const CELL = 512;
const GRID_MAX_SIDE = 2048;
const WHITE = '#ffffff';

const toPng = (bytes: Uint8Array) => sharp(bytes).rotate().flatten({ background: WHITE }).png().toBuffer();

/**
 * Writes the reference images for one run into `dir`: the person first, then
 * one image per piece, or with four or more pieces one grid of all of them
 * in dressing order (left to right, top to bottom) on white.
 */
export async function buildReferences(
  person: Uint8Array,
  pieces: RefPiece[],
  dir: string,
): Promise<{ files: string[]; layout: 'separate' | 'grid'; order: Category[] }> {
  const ordered = orderPieces(pieces);
  const order = ordered.map((piece) => piece.category);
  const personFile = join(dir, 'person.png');
  writeFileSync(personFile, await toPng(person));

  if (ordered.length <= MAX_SEPARATE_PIECES) {
    const files = [personFile];
    for (const [index, piece] of ordered.entries()) {
      const file = join(dir, `piece-${index + 1}.png`);
      writeFileSync(file, await toPng(piece.bytes));
      files.push(file);
    }
    return { files, layout: 'separate', order };
  }

  const columns = ordered.length >= 5 ? 3 : 2;
  const rows = Math.ceil(ordered.length / columns);
  const cell = Math.min(CELL, Math.floor(GRID_MAX_SIDE / Math.max(columns, rows)));
  const tiles = await Promise.all(
    ordered.map(async (piece, index) => ({
      input: await sharp(piece.bytes).rotate().resize(cell, cell, { fit: 'contain', background: WHITE }).flatten({ background: WHITE }).png().toBuffer(),
      left: (index % columns) * cell,
      top: Math.floor(index / columns) * cell,
    })),
  );
  const gridFile = join(dir, 'pieces-grid.png');
  writeFileSync(
    gridFile,
    await sharp({ create: { width: columns * cell, height: rows * cell, channels: 3, background: WHITE } })
      .composite(tiles)
      .png()
      .toBuffer(),
  );
  return { files: [personFile, gridFile], layout: 'grid', order };
}

/**
 * The instruction for the local model, numbered like the references. Only
 * slots are named, never product names or brands, as in the fal.ai prompt.
 * Store pictures often show the piece on a model, and FLUX.2 [klein] copies
 * that person's face, tattoos and other clothes unless told not to (seen in
 * the first real runs), so the prompt says to take only the piece.
 */
export function buildLocalPrompt(order: Category[], layout: 'separate' | 'grid'): string {
  const pieces =
    layout === 'separate'
      ? order.map((category, index) => `Image ${index + 2} is a product photo of the ${SLOT_WORDS[category]}.`).join(' ')
      : `Image 2 shows product photos of the pieces in a grid, left to right, top to bottom: ${order.map((category) => `the ${SLOT_WORDS[category]}`).join(', ')}.`;
  return [
    'Image 1 is the person to dress.',
    pieces,
    'From each product photo take only that piece, and ignore everything else in it: any model wearing it, their face, hair, skin, tattoos, pose and other clothing.',
    'Change only those pieces on the person in image 1, so each looks like its product photo in cut, colour and detail.',
    'Keep everything else about the person in image 1 exactly as it is, including the clothes that are not being replaced.',
    ...DRESSING_RULES,
  ].join(' ');
}

const LONG_SIDE = 1024;
const STEP = 64;
const toStep = (value: number) => Math.max(STEP, Math.round(value / STEP) * STEP);

/** The output size: the person photo's shape, long side 1024, both sides a multiple of 64. */
export function outputSize(width: number, height: number): { width: number; height: number } {
  const scale = LONG_SIDE / Math.max(width, height);
  return { width: toStep(width * scale), height: toStep(height * scale) };
}
