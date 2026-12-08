import { expect, it } from 'vitest';
import { ALLOWED_ENDPOINTS, LOCAL_LOOK_ENDPOINT } from './endpoints';

it('never forwards the local model to fal.ai', () => {
  expect(LOCAL_LOOK_ENDPOINT).toBe('local:flux2-klein-4b');
  expect(ALLOWED_ENDPOINTS).not.toContain(LOCAL_LOOK_ENDPOINT);
});
