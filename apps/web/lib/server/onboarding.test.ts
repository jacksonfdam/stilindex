import { describe, expect, it, vi } from 'vitest';

const cookieStore = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (key: string) => (cookieStore.has(key) ? { value: cookieStore.get(key)! } : undefined),
  }),
}));

import { ONBOARDING_SKIP_COOKIE, hasSkippedOnboarding } from './onboarding';
import { POST } from '@/app/api/onboarding/skip/route';

describe('hasSkippedOnboarding', () => {
  it('is false when the cookie is absent', async () => {
    cookieStore.clear();
    expect(await hasSkippedOnboarding()).toBe(false);
  });

  it('is true when the skip cookie is set', async () => {
    cookieStore.set(ONBOARDING_SKIP_COOKIE, '1');
    expect(await hasSkippedOnboarding()).toBe(true);
  });
});

describe('POST /api/onboarding/skip', () => {
  it('sets the skip cookie and answers 204', async () => {
    const res = await POST();
    expect(res.status).toBe(204);
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain(`${ONBOARDING_SKIP_COOKIE}=1`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Path=/');
  });
});
