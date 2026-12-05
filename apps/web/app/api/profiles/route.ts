import { StyleProfileInputSchema } from '@stilindex/core';
import { createProfile } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { parseBody } from '@/lib/server/http';

/** Creates a style profile. */
export async function POST(req: Request): Promise<Response> {
  const body = await parseBody(req, StyleProfileInputSchema);
  if (!body.ok) return body.response;
  return Response.json(createProfile(getContext().db, body.data), { status: 201 });
}
