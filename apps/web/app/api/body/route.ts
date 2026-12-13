import { BodyProfileSchema } from '@stilindex/core';
import { getBody, saveBody } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { parseBody } from '@/lib/server/http';

/** The shopper's shared body, one per machine. */
export async function GET(): Promise<Response> {
  return Response.json(getBody(getContext().db));
}

/** Replaces the shared body. */
export async function PUT(req: Request): Promise<Response> {
  const body = await parseBody(req, BodyProfileSchema);
  if (!body.ok) return body.response;
  return Response.json(saveBody(getContext().db, body.data));
}
