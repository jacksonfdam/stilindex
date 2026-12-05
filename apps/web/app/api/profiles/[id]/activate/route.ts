import { setActiveProfile } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { jsonError } from '@/lib/server/http';

/** Makes this profile the one looks are built for. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  return setActiveProfile(getContext().db, id)
    ? new Response(null, { status: 204 })
    : jsonError(404, 'not_found', 'No profile has this id');
}
