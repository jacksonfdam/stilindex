import { afterEach, describe, expect, it, vi } from 'vitest';
import type { QuizAnswers } from '@stilindex/core';

const callApi = vi.fn();
vi.mock('@/lib/api', () => ({ callApi: (...args: unknown[]) => callApi(...args) }));

import { commitQuiz } from './onboarding';

const answers: QuizAnswers = {
  department: 'men',
  styleTags: ['techwear'],
  palette: ['black'],
  topFits: ['boxy'],
  trouserCuts: ['wide-leg'],
  exclusions: [],
  budgetMinSEK: 1000,
  budgetMaxSEK: 3000,
};

afterEach(() => {
  callApi.mockReset();
});

describe('commitQuiz', () => {
  it('creates, activates, and deletes the seeded default on onboarding', async () => {
    callApi
      .mockResolvedValueOnce({ ok: true, data: { id: 'new' } }) // create
      .mockResolvedValueOnce({ ok: true, data: undefined }) // activate
      .mockResolvedValueOnce({ ok: true, data: undefined }); // delete

    const result = await commitQuiz(answers, { seededDefaultId: 'seed' });

    expect(result.ok).toBe(true);
    expect(callApi).toHaveBeenNthCalledWith(1, 'POST', '/api/profiles', expect.objectContaining({ department: 'men' }));
    expect(callApi).toHaveBeenNthCalledWith(2, 'POST', '/api/profiles/new/activate');
    expect(callApi).toHaveBeenNthCalledWith(3, 'DELETE', '/api/profiles/seed');
  });

  it('surfaces the error and skips delete when activate fails', async () => {
    callApi
      .mockResolvedValueOnce({ ok: true, data: { id: 'new' } })
      .mockResolvedValueOnce({ ok: false, status: 500, code: 'error', message: 'boom' });

    const result = await commitQuiz(answers, { seededDefaultId: 'seed' });

    expect(result.ok).toBe(false);
    expect(callApi).toHaveBeenCalledTimes(2);
  });

  it('returns the create failure without activating', async () => {
    callApi.mockResolvedValueOnce({ ok: false, status: 400, code: 'invalid_input', message: 'bad' });

    const result = await commitQuiz(answers, {});

    expect(result.ok).toBe(false);
    expect(callApi).toHaveBeenCalledTimes(1);
  });

  it('does not delete anything in new mode', async () => {
    callApi
      .mockResolvedValueOnce({ ok: true, data: { id: 'new' } })
      .mockResolvedValueOnce({ ok: true, data: undefined });

    const result = await commitQuiz(answers, {});

    expect(result.ok).toBe(true);
    expect(callApi).toHaveBeenCalledTimes(2);
  });
});
