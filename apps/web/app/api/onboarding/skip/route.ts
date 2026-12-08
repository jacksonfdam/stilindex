import { ONBOARDING_SKIP_COOKIE } from '@/lib/server/onboarding';

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** Records that the user dismissed the first-run onboarding quiz. */
export async function POST(): Promise<Response> {
  const response = new Response(null, { status: 204 });
  response.headers.set(
    'Set-Cookie',
    `${ONBOARDING_SKIP_COOKIE}=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ONE_YEAR_SECONDS}`,
  );
  return response;
}
