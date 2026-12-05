import type { ZodType } from 'zod';

/** The single error shape every route answers with. */
export function jsonError(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

export type Parsed<T> = { ok: true; data: T } | { ok: false; response: Response };

/** Turns a failed validation into a 400 that names the first field at fault. */
export function invalidInput(issues: { path: PropertyKey[]; message: string }[]): Response {
  const issue = issues[0];
  const where = issue && issue.path.length > 0 ? `${issue.path.map(String).join('.')}: ` : '';
  return jsonError(400, 'invalid_input', `${where}${issue?.message ?? 'Invalid input'}`);
}

/** Validates any value against a schema, answering 400 `invalid_input` when it does not fit. */
export function parseWith<T>(schema: ZodType<T>, value: unknown): Parsed<T> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return { ok: true, data: parsed.data };
  return { ok: false, response: invalidInput(parsed.error.issues) };
}

/** Reads and validates a JSON request body. Malformed JSON is a 400, never a crash. */
export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<Parsed<T>> {
  // A web page can post text or form bodies to another origin without asking; JSON it cannot.
  if (!(req.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) {
    return { ok: false, response: jsonError(415, 'unsupported_type', 'Send the request body as application/json') };
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { ok: false, response: jsonError(400, 'invalid_input', 'The request body is not valid JSON') };
  }
  return parseWith(schema, body);
}
