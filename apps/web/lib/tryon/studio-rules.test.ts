import { describe, expect, it } from 'vitest';
import type { LocalStatus } from '@/lib/local-tryon/status';
import { DEFAULT_LOOK_ENDPOINT, LOCAL_LOOK_ENDPOINT } from './endpoints';
import { consentStorageKey, stepRules } from './studio-rules';

const USABLE: LocalStatus = { usable: true, untested: false, version: 'sd' };
const base = { local: USABLE, hasKey: false, agreed: true, hasPhoto: true, busy: false, pieceCount: 2 };

describe('stepRules', () => {
  it('lets the local model dress without a key, for free', () => {
    expect(stepRules({ ...base, endpoint: LOCAL_LOOK_ENDPOINT })).toEqual({ isLocal: true, needsKey: false, canDress: true, missing: '', costLabel: 'Free', fullLookWarning: false });
  });

  it('needs a key for a fal.ai model', () => {
    expect(stepRules({ ...base, endpoint: DEFAULT_LOOK_ENDPOINT })).toMatchObject({ isLocal: false, needsKey: true, canDress: false, missing: 'Needs your key.', costLabel: '$0.03' });
  });

  it('cannot dress locally when local try-on is not usable, and says why', () => {
    const local: LocalStatus = { usable: false, code: 'broken', message: 'Local try-on is incomplete.' };
    expect(stepRules({ ...base, local, endpoint: LOCAL_LOOK_ENDPOINT })).toMatchObject({ canDress: false, missing: 'Local try-on is incomplete.' });
  });

  it('still needs a photo and the agreement', () => {
    expect(stepRules({ ...base, hasPhoto: false, endpoint: LOCAL_LOOK_ENDPOINT })).toMatchObject({ canDress: false, missing: 'Needs a photo.' });
    expect(stepRules({ ...base, agreed: false, endpoint: LOCAL_LOOK_ENDPOINT })).toMatchObject({ canDress: false, missing: 'Needs your agreement above.' });
  });

  it('cannot dress while a run is going', () => {
    expect(stepRules({ ...base, busy: true, endpoint: LOCAL_LOOK_ENDPOINT }).canDress).toBe(false);
  });
});

describe('full looks on this computer', () => {
  // On the real check, four or five pieces mostly came out with only one or two applied.
  it('warns when the local model gets four or more pieces', () => {
    expect(stepRules({ ...base, pieceCount: 4, endpoint: LOCAL_LOOK_ENDPOINT }).fullLookWarning).toBe(true);
    expect(stepRules({ ...base, pieceCount: 3, endpoint: LOCAL_LOOK_ENDPOINT }).fullLookWarning).toBe(false);
    expect(stepRules({ ...base, pieceCount: 5, endpoint: DEFAULT_LOOK_ENDPOINT }).fullLookWarning).toBe(false);
  });
});

describe('consentStorageKey', () => {
  // Agreeing that the photo stays on this computer is not agreeing to send it to fal.ai.
  it('keeps the agreement for each model apart', () => {
    expect(consentStorageKey(true)).not.toBe(consentStorageKey(false));
  });
});
