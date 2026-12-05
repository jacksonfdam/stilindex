import { CATEGORIES, completeLook, type Slots } from '@stilindex/core';
import { z } from 'zod';
import { MAX_PIECES, PIECE_ID } from '@/lib/pieces';
import { getContext } from '@/lib/server/context';
import { parseBody } from '@/lib/server/http';
import { resolveLook } from '@/lib/server/looks';

const pieceIds = z.array(z.string().regex(PIECE_ID)).max(MAX_PIECES);

const CompleteSchema = z.object({
  /** The pieces currently in the builder. */
  pieceIds,
  /** Those of them that must stay. Owned pieces always stay. */
  lockedIds: pieceIds,
});

/**
 * Fills the open slots of a look around its locked pieces. A look that
 * cannot be completed is a normal answer, not an error: the response says
 * which slot has nothing to offer, or that the locked pieces cost too much.
 */
export async function POST(req: Request): Promise<Response> {
  const body = await parseBody(req, CompleteSchema);
  if (!body.ok) return body.response;

  const ctx = getContext();
  const lockedIds = new Set(body.data.lockedIds);
  const { look: current } = resolveLook(body.data.pieceIds, ctx);

  const locked: Slots = {};
  for (const category of CATEGORIES) {
    const piece = current?.pieces[category];
    if (piece && (piece.kind === 'owned' || lockedIds.has(piece.item.id))) {
      locked[category] = { ...piece, locked: true };
    }
  }

  const result = completeLook({ locked, candidates: ctx.candidates, profile: ctx.profile });
  return Response.json(result);
}
