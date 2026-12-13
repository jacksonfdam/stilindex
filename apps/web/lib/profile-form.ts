import { StyleProfileInputSchema, type StyleProfileInput } from '@stilindex/core';

/** The profile as the form holds it: every typed field is still text. */
export interface ProfileFormValues {
  name: string;
  department: string;
  trouserCuts: string[];
  topFits: string[];
  styleTags: string[];
  palette: string[];
  exclusions: string[];
  budgetMinSEK: string;
  budgetMaxSEK: string;
}

export type ProfileField = keyof ProfileFormValues;

export type ProfileValidation =
  | { ok: true; data: StyleProfileInput }
  | { ok: false; errors: Partial<Record<ProfileField, string>> };

const LIST_MESSAGE = 'Up to 30 entries of at most 40 characters each.';

/** What to tell the user when a field is wrong, in terms of what to type instead. */
const MESSAGES: Record<ProfileField, string> = {
  name: 'Give the profile a name of up to 60 characters.',
  department: 'Choose a department.',
  trouserCuts: LIST_MESSAGE,
  topFits: LIST_MESSAGE,
  styleTags: LIST_MESSAGE,
  palette: LIST_MESSAGE,
  exclusions: LIST_MESSAGE,
  budgetMinSEK: 'Enter a whole number of kronor, 0 or more.',
  budgetMaxSEK: 'Enter a whole number of kronor, 0 or more.',
};

const BUDGET_ORDER_MESSAGE = 'Minimum cannot be higher than maximum.';

/** Reads a whole number typed by a person, allowing a thousands gap. NaN when it is anything else. */
export function wholeNumber(text: string): number {
  const compact = text.replace(/\s/g, '');
  return /^\d+$/.test(compact) ? Number(compact) : Number.NaN;
}

/** The same, but an empty string means "not given" rather than NaN. */
export const optionalNumber = (text: string): number | null => (text.trim() === '' ? null : wholeNumber(text));

export function profileToValues(profile: StyleProfileInput): ProfileFormValues {
  return {
    name: profile.name,
    department: profile.department,
    trouserCuts: profile.trouserCuts,
    topFits: profile.topFits,
    styleTags: profile.styleTags,
    palette: profile.palette,
    exclusions: profile.exclusions,
    budgetMinSEK: String(profile.budgetMinSEK),
    budgetMaxSEK: String(profile.budgetMaxSEK),
  };
}

/**
 * Checks what the user typed against the shared profile schema, the same one
 * the server uses, and returns one plain-language message per field at fault.
 */
export function validateProfile(values: ProfileFormValues): ProfileValidation {
  const parsed = StyleProfileInputSchema.safeParse({
    ...values,
    budgetMinSEK: wholeNumber(values.budgetMinSEK),
    budgetMaxSEK: wholeNumber(values.budgetMaxSEK),
  });
  if (parsed.success) return { ok: true, data: parsed.data };

  const errors: Partial<Record<ProfileField, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as ProfileField | undefined;
    if (!field || !(field in MESSAGES) || errors[field]) continue;
    // The only cross-field rule is the budget order, reported by the schema as a custom issue.
    errors[field] = issue.code === 'custom' ? BUDGET_ORDER_MESSAGE : MESSAGES[field];
  }
  return { ok: false, errors };
}
