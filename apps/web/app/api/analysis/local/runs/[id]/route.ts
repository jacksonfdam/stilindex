import { analysisRunManager } from '@/lib/local-analysis/manager';

/** The current state of an analysis run. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  return Response.json(analysisRunManager().poll(id));
}

/** Abandons an analysis run. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  analysisRunManager().cancel(id);
  return new Response(null, { status: 204 });
}
