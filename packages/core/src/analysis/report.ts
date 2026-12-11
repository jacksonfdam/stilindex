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

const HEX = /^#[0-9a-fA-F]{6}$/;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function dig(value: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>((acc, key) => asRecord(acc)[key], value);
}

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(cleanString).filter((s) => s !== '') : [];
}

/** Keeps only well-formed advice entries; drops anything without a label. */
function adviceList(value: unknown): { label: string; note: string }[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => ({ label: cleanString(asRecord(entry).label), note: cleanString(asRecord(entry).note) }))
    .filter((a) => a.label !== '');
}

/** Keeps only swatches with a name and a valid hex; a missing/blank vocab becomes null. */
function swatchList(value: unknown): ColorSwatch[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      const r = asRecord(entry);
      const vocab = cleanString(r.vocab);
      return { name: cleanString(r.name), hex: cleanString(r.hex), vocab: vocab === '' ? null : vocab };
    })
    .filter((s) => s.name !== '' && HEX.test(s.hex));
}

function clampScore(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 50;
}

/**
 * Builds a strict {@link StyleReport} from a model's loosely-shaped object,
 * filling missing sections with safe defaults and dropping malformed palette
 * swatches or advice entries rather than rejecting the whole report. Returns
 * null only when there is no usable style direction (the one field a real
 * report must carry). The result is re-validated against
 * {@link StyleReportSchema}, so what callers store is always strict.
 */
export function coerceStyleReport(value: unknown): StyleReport | null {
  const title = cleanString(dig(value, 'styleDirection', 'title'));
  if (title === '') return null;

  const candidate = {
    scoreOutof100: clampScore(asRecord(value).scoreOutof100),
    styleDirection: { title, summary: cleanString(dig(value, 'styleDirection', 'summary')) },
    facePresence: stringList(asRecord(value).facePresence),
    hair: { recommended: adviceList(dig(value, 'hair', 'recommended')), avoid: adviceList(dig(value, 'hair', 'avoid')) },
    grooming: adviceList(asRecord(value).grooming),
    silhouettes: {
      recommended: adviceList(dig(value, 'silhouettes', 'recommended')),
      avoid: adviceList(dig(value, 'silhouettes', 'avoid')),
    },
    palette: { neutrals: swatchList(dig(value, 'palette', 'neutrals')), accents: swatchList(dig(value, 'palette', 'accents')) },
    accessories: {
      recommended: adviceList(dig(value, 'accessories', 'recommended')),
      avoid: adviceList(dig(value, 'accessories', 'avoid')),
    },
    strengths: stringList(asRecord(value).strengths),
    focusAreas: stringList(asRecord(value).focusAreas),
    goldenRule: cleanString(asRecord(value).goldenRule),
  };

  const parsed = StyleReportSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
