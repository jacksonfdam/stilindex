import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Category } from '@stilindex/core';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { buildLocalPrompt, buildReferences, outputSize, type RefPiece } from './references';

const png = (width: number, height: number, colour: string) =>
  sharp({ create: { width, height, channels: 3, background: colour } })
    .png()
    .toBuffer()
    .then((buffer) => new Uint8Array(buffer));

const CATEGORIES: Category[] = ['accessory', 'footwear', 'bottom', 'top', 'outerwear'];

async function pieces(count: number): Promise<RefPiece[]> {
  const list: RefPiece[] = [];
  for (let i = 0; i < count; i++) list.push({ category: CATEGORIES[i % CATEGORIES.length]!, bytes: await png(300, 400, '#336699') });
  return list;
}

const dir = () => mkdtempSync(join(tmpdir(), 'stilindex-refs-'));

describe('buildReferences', () => {
  it('sends up to three pieces as one reference each, after the person', async () => {
    const result = await buildReferences(await png(600, 800, '#ffffff'), await pieces(3), dir());
    expect(result.layout).toBe('separate');
    expect(result.files).toHaveLength(4);
    expect(result.order).toEqual(['bottom', 'footwear', 'accessory']);
  });

  it('puts four or more pieces in one grid, in dressing order', async () => {
    for (const count of [4, 13]) {
      const result = await buildReferences(await png(600, 800, '#ffffff'), await pieces(count), dir());
      expect(result.layout).toBe('grid');
      expect(result.files).toHaveLength(2);
      expect(result.order[0]).toBe('top');
      const grid = await sharp(readFileSync(result.files[1]!)).metadata();
      expect(Math.max(grid.width ?? 0, grid.height ?? 0)).toBeLessThanOrEqual(2048);
    }
  });

  it('writes the person first, as given', async () => {
    const result = await buildReferences(await png(600, 800, '#ffffff'), await pieces(1), dir());
    expect((await sharp(readFileSync(result.files[0]!)).metadata()).width).toBe(600);
  });
});

describe('buildLocalPrompt', () => {
  it('numbers separate references after the person', () => {
    const prompt = buildLocalPrompt(['top', 'bottom'], 'separate');
    expect(prompt).toContain('Image 1 is the person to dress.');
    expect(prompt).toContain('Image 2 is a product photo of the top.');
    expect(prompt).toContain('Image 3 is a product photo of the trousers.');
    expect(prompt).toContain('Keep the face, body shape, skin tone, hair and pose');
  });

  it('describes a grid by position', () => {
    const prompt = buildLocalPrompt(['top', 'bottom', 'footwear', 'accessory'], 'grid');
    expect(prompt).toContain('Image 2 shows product photos of the pieces in a grid, left to right, top to bottom: the top, the trousers, the shoes, the accessory.');
    expect(prompt).toContain('Keep the face, body shape, skin tone, hair and pose');
  });
});

describe('buildLocalPrompt, product photos with a model in them', () => {
  // Store pictures often show the piece on a model; the model copied that person's beard, tattoos and jeans.
  it('takes only the piece from each product photo and keeps the rest of the person', () => {
    for (const layout of ['separate', 'grid'] as const) {
      const prompt = buildLocalPrompt(['top'], layout);
      expect(prompt).toContain('From each product photo take only that piece, and ignore everything else in it: any model wearing it, their face, hair, skin, tattoos, pose and other clothing.');
      expect(prompt).toContain('Keep everything else about the person in image 1 exactly as it is, including the clothes that are not being replaced.');
    }
  });
});

describe('outputSize', () => {
  it('keeps the photo aspect with a long side of 1024 and sides in multiples of 64', () => {
    expect(outputSize(1536, 2048)).toEqual({ width: 768, height: 1024 });
    const wide = outputSize(3000, 1000);
    expect(wide.width).toBe(1024);
    expect(wide.height % 64).toBe(0);
    expect(wide.height).toBe(320);
  });
});
