import { NextResponse, type NextRequest } from 'next/server';
import { refusalFor } from '@/lib/server/guard';

/**
 * Runs before every request. Refuses anything that is not addressed to this
 * machine or that another website sent, and tells the browser not to let
 * other sites embed or frame what the app serves.
 */
export function proxy(request: NextRequest): NextResponse {
  const refusal = refusalFor(request);
  if (refusal) {
    return NextResponse.json({ error: { code: refusal.code, message: refusal.message } }, { status: refusal.status });
  }

  const response = NextResponse.next();
  response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
