import { deleteOwned } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { jsonError } from '@/lib/server/http';
import { deleteOwnedImage } from '@/lib/server/owned-files';

/** Removes an owned garment and its photo. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const removed = deleteOwned(getContext().db, id);
  if (!removed) return jsonError(404, 'not_found', 'No owned item has this id');
  deleteOwnedImage(removed);
  return new Response(null, { status: 204 });
}
