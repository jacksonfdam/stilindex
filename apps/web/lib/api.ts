/** The outcome of a call to one of the app's own routes. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message: string };

const OFFLINE = 'The app did not answer. Check that it is still running, then try again.';

/**
 * Calls one of the app's routes and always returns a result instead of
 * throwing, so every caller has to deal with failure.
 */
export async function callApi<T = undefined>(method: string, url: string, body?: unknown | FormData): Promise<ApiResult<T>> {
  let response: Response;
  try {
    const isForm = body instanceof FormData;
    response = await fetch(url, {
      method,
      headers: body === undefined || isForm ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, code: 'offline', message: OFFLINE };
  }

  if (response.ok) {
    const data = response.status === 204 ? undefined : await response.json().catch(() => undefined);
    return { ok: true, data: data as T };
  }
  const payload = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  return {
    ok: false,
    status: response.status,
    code: payload?.error?.code ?? 'error',
    message: payload?.error?.message ?? `The request failed (${response.status}).`,
  };
}
