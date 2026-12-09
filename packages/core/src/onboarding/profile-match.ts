import { DEFAULT_PROFILE } from '../defaults';
import type { StyleProfile, StyleProfileInput } from '../schema';

type ProfileFields = StyleProfileInput;
const PROFILE_KEYS = Object.keys(DEFAULT_PROFILE) as (keyof ProfileFields)[];

function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => value === b[index]);
  }
  return a === b;
}

/**
 * True when a profile still carries every field of the seeded example profile,
 * i.e. the user has not changed it. The generated `id` is ignored.
 */
export function isSeededDefault(profile: StyleProfile | StyleProfileInput): boolean {
  return PROFILE_KEYS.every((key) => sameValue(profile[key], DEFAULT_PROFILE[key]));
}

/**
 * Whether the home page should show the onboarding quiz: only on a genuine
 * first run — the single, untouched seeded default — and not after a skip.
 */
export function shouldShowOnboarding(args: {
  active: StyleProfile;
  profileCount: number;
  skipped: boolean;
}): boolean {
  return args.profileCount === 1 && !args.skipped && isSeededDefault(args.active);
}
