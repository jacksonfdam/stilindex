import { randomUUID } from 'node:crypto';
import { COLOR_VOCAB, CategorySchema, FIT_VOCAB, type OwnedItem } from '@stilindex/core';
import { addOwned } from '@stilindex/db';
import { z } from 'zod';
import { getContext } from '@/lib/server/context';
import { jsonError, parseWith } from '@/lib/server/http';
import { OWNED_MAX_BYTES, saveOwnedImage, sniffImageType } from '@/lib/server/owned-files';

const FieldsSchema = z.object({
  title: z.string().trim().min(1).max(60),
  category: CategorySchema,
  color: z.string().refine((value) => COLOR_VOCAB.includes(value), 'Choose a colour from the list'),
  fit: z
    .string()
    .refine((value) => FIT_VOCAB.includes(value), 'Choose a fit from the list')
    .optional(),
});

/** Adds an owned garment with its photo. The photo is checked by content, never by name or declared type. */
export async function POST(req: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, 'invalid_input', 'Send the garment as a form with a photo');
  }

  const text = (name: string): string | undefined => {
    const value = form.get(name);
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const fields = parseWith(FieldsSchema, {
    title: text('title') ?? '',
    category: text('category'),
    color: text('color'),
    fit: text('fit'),
  });
  if (!fields.ok) return fields.response;

  const image = form.get('image');
  if (!(image instanceof File)) return jsonError(400, 'invalid_input', 'image: Add a photo of the garment');
  if (image.size > OWNED_MAX_BYTES) return jsonError(413, 'too_large', 'The photo is larger than 8 MB. Choose a smaller one.');

  const bytes = new Uint8Array(await image.arrayBuffer());
  const type = sniffImageType(bytes);
  if (!type) return jsonError(415, 'unsupported_type', 'The file is not a JPEG, PNG or WebP image.');

  const item: OwnedItem = {
    id: `owned:${randomUUID()}`,
    title: fields.data.title,
    category: fields.data.category,
    colorTags: [fields.data.color],
    fitTags: fields.data.fit ? [fields.data.fit] : [],
    styleTags: [],
    imagePath: saveOwnedImage(bytes, type),
  };
  addOwned(getContext().db, item);
  return Response.json(item, { status: 201 });
}
