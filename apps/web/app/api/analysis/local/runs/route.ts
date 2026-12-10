import { analysisStatus } from '@/lib/local-analysis/status';
import { AnalysisBusyError } from '@/lib/local-analysis/runs';
import { analysisRunManager } from '@/lib/local-analysis/manager';
import { jsonError } from '@/lib/server/http';
import { sniffImageType } from '@/lib/server/owned-files';
import { PHOTO_MAX_BYTES } from '@/lib/tryon/images';

/**
 * Starts a photo analysis on this computer: a multipart form with `photo`.
 * Answers 202 with the run id, which the client then polls. The photo is
 * never stored; only the finished report is.
 */
export async function POST(req: Request): Promise<Response> {
  const status = await analysisStatus();
  if (!status.available) return jsonError(503, 'local_unavailable', 'Local photo analysis is not available.');

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, 'invalid_input', 'Send the photo as a form');
  }

  const photo = form.get('photo');
  if (!(photo instanceof File)) return jsonError(400, 'invalid_input', 'photo: Add a photo');
  if (photo.size > PHOTO_MAX_BYTES) return jsonError(400, 'invalid_input', 'photo: The photo is larger than 25 MB');
  const bytes = new Uint8Array(await photo.arrayBuffer());
  if (!sniffImageType(bytes)) return jsonError(400, 'invalid_input', 'photo: Choose a JPEG, PNG or WebP photo');

  try {
    const id = analysisRunManager().start(Buffer.from(bytes));
    return Response.json({ id }, { status: 202 });
  } catch (error) {
    if (error instanceof AnalysisBusyError) return jsonError(409, 'busy', error.message);
    throw error;
  }
}
