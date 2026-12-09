import { quizAnswersToProfileInput, type QuizAnswers, type StyleProfile } from '@stilindex/core';
import { callApi, type ApiResult } from '@/lib/api';

/**
 * Creates a profile from quiz answers and activates it. On a first run
 * (`seededDefaultId` set) the untouched seeded default is deleted afterwards;
 * a failed delete is ignored — the worst case is one extra profile. Any
 * failure before activation is returned so the caller can show it.
 */
export async function commitQuiz(
  answers: QuizAnswers,
  opts: { seededDefaultId?: string },
): Promise<ApiResult<StyleProfile>> {
  const created = await callApi<StyleProfile>('POST', '/api/profiles', quizAnswersToProfileInput(answers));
  if (!created.ok) return created;

  const activated = await callApi('POST', `/api/profiles/${encodeURIComponent(created.data.id)}/activate`);
  if (!activated.ok) return activated as ApiResult<StyleProfile>;

  if (opts.seededDefaultId && opts.seededDefaultId !== created.data.id) {
    await callApi('DELETE', `/api/profiles/${encodeURIComponent(opts.seededDefaultId)}`);
  }

  return created;
}
