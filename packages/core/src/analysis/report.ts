import { z } from 'zod';

/**
 * The structured style report a local vision model returns for one photo.
 *
 * The schema carries no gender, ethnicity or age field on purpose: Zod's
 * default strip drops any such key the model volunteers, so a protected
 * attribute is never stored or shown. The only identity input in the flow is
 * the shopper's own department choice, collected separately.
 */

/** A labelled piece of advice with a short reason. */
const Advice = z.object({ label: z.string().min(1), note: z.string() });

/** A colour in the palette: a display name and hex, plus its canonical vocab tag when one fits. */
const ColorSwatch = z.object({
  name: z.string().min(1),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /** A `COLOR_VOCAB` member, or null when the colour has no canonical tag. */
  vocab: z.string().min(1).nullable(),
});
export type ColorSwatch = z.infer<typeof ColorSwatch>;

export const StyleReportSchema = z.object({
  scoreOutof100: z.number().int().min(0).max(100),
  styleDirection: z.object({ title: z.string().min(1), summary: z.string() }),
  facePresence: z.array(z.string().min(1)),
  hair: z.object({ recommended: z.array(Advice), avoid: z.array(Advice) }),
  grooming: z.array(Advice),
  silhouettes: z.object({ recommended: z.array(Advice), avoid: z.array(Advice) }),
  palette: z.object({ neutrals: z.array(ColorSwatch), accents: z.array(ColorSwatch) }),
  accessories: z.object({ recommended: z.array(Advice), avoid: z.array(Advice) }),
  strengths: z.array(z.string().min(1)),
  focusAreas: z.array(z.string().min(1)),
  goldenRule: z.string(),
});

export type StyleReport = z.infer<typeof StyleReportSchema>;
