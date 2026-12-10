import { DepartmentSchema, deriveOccasionProfiles } from '@stilindex/core';
import { createProfile, deleteProfile, latestAnalysisRun, setActiveProfile } from '@stilindex/db';
import { z } from 'zod';
import { getContext } from '@/lib/server/context';
import { jsonError, parseWith } from '@/lib/server/http';

const BodySchema = z.object({
  department: DepartmentSchema,
  budget: z.object({ minSEK: z.number().int().min(0), maxSEK: z.number().int().min(0) }).refine((b) => b.minSEK <= b.maxSEK, {
    message: 'Minimum budget cannot exceed maximum budget',
    path: ['minSEK'],
  }),
  /** The seeded first-run profile to remove once the real ones exist. */
  seededDefaultId: z.string().optional(),
});

/**
 * Builds the five occasion profiles from the latest analysis run, stores them,
 * and makes the first one active.
 */
export async function POST(req: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonError(400, 'invalid_input', 'Send the department and budget as JSON');
  }
  const body = parseWith(BodySchema, json);
  if (!body.ok) return body.response;

  const { db } = getContext();
  const run = latestAnalysisRun(db);
  if (!run) return jsonError(409, 'no_analysis', 'Run a photo analysis before building profiles.');

  const profiles = deriveOccasionProfiles(run.report, { department: body.data.department, budget: body.data.budget });
  const created = profiles.map((input) => createProfile(db, input));
  setActiveProfile(db, created[0]!.id);

  // Remove the seeded first-run profile now that real ones exist (mirrors the quiz path).
  const { seededDefaultId } = body.data;
  if (seededDefaultId && !created.some((profile) => profile.id === seededDefaultId)) {
    deleteProfile(db, seededDefaultId);
  }

  return Response.json({ activeId: created[0]!.id, count: created.length }, { status: 201 });
}
