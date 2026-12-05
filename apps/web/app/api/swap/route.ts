import { CategorySchema, swapCandidates } from '@stilindex/core';
import { decodePieces } from '@/lib/pieces';
import { getContext } from '@/lib/server/context';
import { jsonError, parseWith } from '@/lib/server/http';
import { resolveLook } from '@/lib/server/looks';

/** Replacements for one slot of the look named by `pieces`, keeping the rest of it as it is. */
export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const slot = parseWith(CategorySchema, params.get('slot') ?? undefined);
  if (!slot.ok) return slot.response;

  const ctx = getContext();
  const { look } = resolveLook(decodePieces(params.get('pieces') ?? undefined), ctx);
  if (!look) return jsonError(404, 'not_found', 'None of these pieces exist any more');

  return Response.json({
    candidates: swapCandidates({ look, slot: slot.data, candidates: ctx.candidates, profile: ctx.profile }),
  });
}
