import { describe, expect, it } from 'vitest';
import { ALLOWED_ENDPOINTS, LOCAL_LOOK_ENDPOINT, LOCAL_MODEL_ENDPOINT } from './endpoints';

it('never forwards the local model to fal.ai', () => {
  expect(LOCAL_LOOK_ENDPOINT).toBe('local:flux2-klein-4b');
  expect(ALLOWED_ENDPOINTS).not.toContain(LOCAL_LOOK_ENDPOINT);
});

describe('LOCAL_MODEL_ENDPOINT', () => {
  it('is the local Modly sentinel', () => {
    expect(LOCAL_MODEL_ENDPOINT).toBe('local:modly');
  });

  it('is never forwarded by the fal proxy', () => {
    expect(ALLOWED_ENDPOINTS).not.toContain(LOCAL_MODEL_ENDPOINT);
  });
});
