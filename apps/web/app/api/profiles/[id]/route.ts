import { StyleProfileInputSchema } from '@stilindex/core';
import { LastProfileError, deleteProfile, updateProfile } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { jsonError, parseBody } from '@/lib/server/http';

interface RouteParams {
  params: Promise<{ id: string }>;
}

const notFound = () => jsonError(404, 'not_found', 'No profile has this id');

/** Replaces a profile's contents. */
export async function PUT(req: Request, { params }: RouteParams): Promise<Response> {
  const { id } = await params;
  const body = await parseBody(req, StyleProfileInputSchema);
  if (!body.ok) return body.response;
  const updated = updateProfile(getContext().db, id, body.data);
  return updated ? Response.json(updated) : notFound();
}

/** Deletes a profile. The last remaining profile cannot be deleted. */
export async function DELETE(_req: Request, { params }: RouteParams): Promise<Response> {
  const { id } = await params;
  try {
    return deleteProfile(getContext().db, id) ? new Response(null, { status: 204 }) : notFound();
  } catch (error) {
    if (error instanceof LastProfileError) {
      return jsonError(409, 'last_profile', 'This is your only profile. Create another before deleting it.');
    }
    throw error;
  }
}
