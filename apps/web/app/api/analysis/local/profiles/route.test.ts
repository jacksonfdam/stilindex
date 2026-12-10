import { createProfile, getActiveProfile, listProfiles, saveAnalysisRun } from '@stilindex/db';
import { DEFAULT_PROFILE } from '@stilindex/core';
import type { StyleReport } from '@stilindex/core';
import { describe, expect, it } from 'vitest';
import { getContext } from '@/lib/server/context';
import { jsonRequest, withTempDataDir } from '@/tests/temp-data-dir';
import { OCCASIONS } from '@stilindex/core';
import { POST } from './route';

withTempDataDir();

const report: StyleReport = {
  scoreOutof100: 80,
  styleDirection: { title: 'Modern Classic', summary: '' },
  facePresence: [],
  hair: { recommended: [], avoid: [] },
  grooming: [],
  silhouettes: { recommended: [{ label: 'slim', note: '' }], avoid: [{ label: 'oversized', note: '' }] },
  palette: { neutrals: [{ name: 'Navy', hex: '#2a3450', vocab: 'navy' }], accents: [] },
  accessories: { recommended: [], avoid: [] },
  strengths: [],
  focusAreas: [],
  goldenRule: '',
};

describe('POST /api/analysis/local/profiles', () => {
  // Shares one data directory with the next test, so this must run on the empty db first.
  it('refuses when no analysis has been run', async () => {
    const response = await POST(jsonRequest('POST', { department: 'men', budget: { minSEK: 500, maxSEK: 3000 } }));
    expect(response.status).toBe(409);
  });

  it('creates one profile per occasion from the latest run and activates one', async () => {
    saveAnalysisRun(getContext().db, report);

    const before = listProfiles(getContext().db).length;
    const response = await POST(jsonRequest('POST', { department: 'men', budget: { minSEK: 500, maxSEK: 3000 } }));

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.count).toBe(OCCASIONS.length);
    expect(listProfiles(getContext().db).length).toBe(before + OCCASIONS.length);
    expect(getActiveProfile(getContext().db)?.id).toBe(body.activeId);
  });

  it('removes the seeded default profile it is given', async () => {
    const seeded = createProfile(getContext().db, DEFAULT_PROFILE);
    saveAnalysisRun(getContext().db, report);

    await POST(jsonRequest('POST', { department: 'men', budget: { minSEK: 500, maxSEK: 3000 }, seededDefaultId: seeded.id }));

    expect(listProfiles(getContext().db).some((p) => p.id === seeded.id)).toBe(false);
  });
});
