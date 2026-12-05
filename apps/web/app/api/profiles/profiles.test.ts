import { DEFAULT_PROFILE } from '@stilindex/core';
import { deleteProfile, listProfiles } from '@stilindex/db';
import { describe, expect, it } from 'vitest';
import { getContext } from '@/lib/server/context';
import { jsonRequest, routeParams, withTempDataDir } from '@/tests/temp-data-dir';
import { POST as ACTIVATE } from './[id]/activate/route';
import { DELETE, PUT } from './[id]/route';
import { POST } from './route';

withTempDataDir();

const post = (body: unknown) => POST(jsonRequest('POST', body));

describe('POST /api/profiles', () => {
  it('creates a valid profile', async () => {
    const res = await post({ ...DEFAULT_PROFILE, name: 'Second' });
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.name).toBe('Second');
    expect(listProfiles(getContext().db).map((p) => p.id)).toContain(created.id);
  });

  it.each([
    ['minimum above maximum', { ...DEFAULT_PROFILE, budgetMinSEK: 5000, budgetMaxSEK: 1000 }],
    ['a text budget', { ...DEFAULT_PROFILE, budgetMaxSEK: 'lots' }],
    ['a negative budget', { ...DEFAULT_PROFILE, budgetMinSEK: -1 }],
    ['a missing name', { ...DEFAULT_PROFILE, name: '' }],
    ['malformed JSON', '{not json'],
    ['a non-object body', 42],
  ])('rejects %s with 400 invalid_input', async (_label, body) => {
    const before = listProfiles(getContext().db).length;
    const res = await post(body);
    expect(res.status).toBe(400);
    const payload = await res.json();
    expect(payload.error.code).toBe('invalid_input');
    expect(typeof payload.error.message).toBe('string');
    expect(listProfiles(getContext().db)).toHaveLength(before);
  });
});

describe('PUT and DELETE /api/profiles/[id]', () => {
  it('updates an existing profile', async () => {
    const { profile } = getContext();
    const res = await PUT(jsonRequest('PUT', { ...DEFAULT_PROFILE, budgetMaxSEK: 6000 }), routeParams({ id: profile.id }));
    expect(res.status).toBe(200);
    expect(getContext().profile.budgetMaxSEK).toBe(6000);
  });

  it('rejects an invalid update and leaves the profile alone', async () => {
    const { profile } = getContext();
    const res = await PUT(jsonRequest('PUT', { ...DEFAULT_PROFILE, budgetMinSEK: 9000, budgetMaxSEK: 10 }), routeParams({ id: profile.id }));
    expect(res.status).toBe(400);
    expect(getContext().profile.budgetMaxSEK).toBe(profile.budgetMaxSEK);
  });

  it('answers 404 for an unknown profile', async () => {
    expect((await PUT(jsonRequest('PUT', DEFAULT_PROFILE), routeParams({ id: 'nope' }))).status).toBe(404);
    expect((await DELETE(jsonRequest('DELETE'), routeParams({ id: 'nope' }))).status).toBe(404);
    expect((await ACTIVATE(jsonRequest('POST'), routeParams({ id: 'nope' }))).status).toBe(404);
  });

  it('activates another profile', async () => {
    const created = await (await post({ ...DEFAULT_PROFILE, name: 'Third' })).json();
    expect((await ACTIVATE(jsonRequest('POST'), routeParams({ id: created.id }))).status).toBe(204);
    expect(getContext().profile.id).toBe(created.id);
  });

  it('deletes a profile, and answers 409 for the last one', async () => {
    const { db, profile: only } = getContext();
    for (const profile of listProfiles(db)) if (profile.id !== only.id) deleteProfile(db, profile.id);

    const extra = await (await post({ ...DEFAULT_PROFILE, name: 'Extra' })).json();
    expect((await DELETE(jsonRequest('DELETE'), routeParams({ id: extra.id }))).status).toBe(204);

    const res = await DELETE(jsonRequest('DELETE'), routeParams({ id: only.id }));
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('last_profile');
    expect(listProfiles(db)).toHaveLength(1);
  });
});
