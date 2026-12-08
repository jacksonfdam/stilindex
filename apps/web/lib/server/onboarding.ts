import { cookies } from 'next/headers';

/** Set once the user skips or completes the onboarding quiz, so the gate stops firing. */
export const ONBOARDING_SKIP_COOKIE = 'stilindex_onboarding_skipped';

/** Whether the user has dismissed the first-run onboarding quiz. */
export async function hasSkippedOnboarding(): Promise<boolean> {
  const store = await cookies();
  return store.get(ONBOARDING_SKIP_COOKIE)?.value === '1';
}
