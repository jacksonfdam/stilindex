import { EMPTY_BODY } from '@stilindex/core';
import { getBody } from '@stilindex/db';
import { describe, expect, it } from 'vitest';
import { getContext } from '@/lib/server/context';
import { jsonRequest, withTempDataDir } from '@/tests/temp-data-dir';
import { GET, PUT } from './route';

withTempDataDir();

describe('body route', () => {
  // Shares one data directory with the next tests, so this runs on the empty db first.
  it('GET returns an empty body on a fresh database', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(EMPTY_BODY);
  });

  it('PUT saves the shared body and GET reads it back', async () => {
    const res = await PUT(jsonRequest('PUT', { age: 45, heightCm: 187, weightKg: 100, proportions: 'broad' }));
    expect(res.status).toBe(200);
    expect(getBody(getContext().db)).toEqual({ age: 45, heightCm: 187, weightKg: 100, proportions: 'broad' });

    const got = await GET();
    expect(await got.json()).toEqual({ age: 45, heightCm: 187, weightKg: 100, proportions: 'broad' });
  });

  it('PUT rejects an out-of-range value', async () => {
    const res = await PUT(jsonRequest('PUT', { ...EMPTY_BODY, age: 5 }));
    expect(res.status).toBe(400);
  });
});
