import type { Department, StyleProfileInput } from '../schema';
import { COLOR_VOCAB, FIT_VOCAB, STYLE_VOCAB } from '../vocab';
import type { StyleReport } from './report';

/**
 * The five occasions a photo analysis builds profiles for. Each scales the
 * shopper's base budget and leans on a few canonical style tags; the rest of
 * every profile comes from the report (palette, fits, exclusions).
 */
export interface Occasion {
  key: string;
  label: string;
  /** Multipliers applied to the shopper's base budget. */
  budgetScale: { min: number; max: number };
  /** Style leanings, kept only where they are real `STYLE_VOCAB` tags. */
  styleLean: string[];
}

export const OCCASIONS: readonly Occasion[] = [
  { key: 'business', label: 'Business / Office', budgetScale: { min: 1, max: 1.3 }, styleLean: ['minimalist', 'workwear'] },
  { key: 'smart-casual', label: 'Smart Casual', budgetScale: { min: 0.7, max: 1 }, styleLean: ['minimalist'] },
  { key: 'date-night', label: 'Date Night', budgetScale: { min: 0.8, max: 1.1 }, styleLean: ['minimalist'] },
  { key: 'weekend', label: 'Weekend / Casual', budgetScale: { min: 0.5, max: 0.8 }, styleLean: ['utility', 'skate'] },
  { key: 'formal', label: 'Formal / Events', budgetScale: { min: 1.2, max: 1.6 }, styleLean: ['minimalist'] },
] as const;

const canonical = (values: string[], vocab: string[]): string[] => {
  const allowed = new Set(vocab);
  return [...new Set(values.map((value) => value.trim().toLowerCase()))].filter((value) => allowed.has(value));
};

/** Builds one `StyleProfileInput` per occasion from a report, the shopper's department and base budget. */
export function deriveOccasionProfiles(
  report: StyleReport,
  opts: { department: Department; budget: { minSEK: number; maxSEK: number } },
): StyleProfileInput[] {
  const palette = canonical(
    [...report.palette.neutrals, ...report.palette.accents].map((swatch) => swatch.vocab ?? ''),
    COLOR_VOCAB,
  );
  const fits = canonical(report.silhouettes.recommended.map((advice) => advice.label), FIT_VOCAB);
  // Avoid labels are free model text, so cap length and count to the profile's
  // exclusion limits (<=40 chars, <=30 entries) or createProfile would reject them.
  const exclusions = [
    ...new Set([...report.silhouettes.avoid, ...report.accessories.avoid].map((advice) => advice.label.trim().toLowerCase())),
  ]
    .filter((phrase) => phrase !== '' && phrase.length <= 40)
    .slice(0, 30);

  return OCCASIONS.map((occasion) => ({
    name: occasion.label,
    department: opts.department,
    age: null,
    heightCm: null,
    weightKg: null,
    proportions: '',
    trouserCuts: fits,
    topFits: fits,
    styleTags: canonical(occasion.styleLean, STYLE_VOCAB),
    palette,
    exclusions,
    budgetMinSEK: Math.round(opts.budget.minSEK * occasion.budgetScale.min),
    budgetMaxSEK: Math.round(opts.budget.maxSEK * occasion.budgetScale.max),
  }));
}
