import { BodyProfileSchema, type BodyProfile } from '@stilindex/core';
import { optionalNumber } from './profile-form';

/** The shared body as the form holds it: every typed field is still text. */
export interface BodyFormValues {
  age: string;
  heightCm: string;
  weightKg: string;
  proportions: string;
}

export type BodyField = keyof BodyFormValues;

export type BodyValidation =
  | { ok: true; data: BodyProfile }
  | { ok: false; errors: Partial<Record<BodyField, string>> };

/** What to tell the user when a field is wrong, in terms of what to type instead. */
const MESSAGES: Record<BodyField, string> = {
  age: 'Enter an age between 13 and 120, or leave it empty.',
  heightCm: 'Enter a height between 100 and 250 cm, or leave it empty.',
  weightKg: 'Enter a weight between 30 and 300 kg, or leave it empty.',
  proportions: 'Keep this under 500 characters.',
};

export function bodyToValues(body: BodyProfile): BodyFormValues {
  const text = (value: number | null): string => (value === null ? '' : String(value));
  return {
    age: text(body.age),
    heightCm: text(body.heightCm),
    weightKg: text(body.weightKg),
    proportions: body.proportions,
  };
}

/** Checks the typed body against the shared schema, one plain message per field at fault. */
export function validateBody(values: BodyFormValues): BodyValidation {
  const parsed = BodyProfileSchema.safeParse({
    age: optionalNumber(values.age),
    heightCm: optionalNumber(values.heightCm),
    weightKg: optionalNumber(values.weightKg),
    proportions: values.proportions,
  });
  if (parsed.success) return { ok: true, data: parsed.data };

  const errors: Partial<Record<BodyField, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as BodyField | undefined;
    if (!field || !(field in MESSAGES) || errors[field]) continue;
    errors[field] = MESSAGES[field];
  }
  return { ok: false, errors };
}
