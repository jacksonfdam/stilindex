import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK_ENDPOINT, MODEL_ENDPOINT } from '../lib/tryon/endpoints';
import { parseVerifyArgs, plannedCostUSD, redactKey } from './verify-args';

describe('parseVerifyArgs', () => {
  it('reads the photo, the pieces and the default endpoint', () => {
    expect(parseVerifyArgs(['--photo', 'me.jpg', '--pieces', 'kappahl:1,kappahl:2'])).toEqual({
      ok: true,
      args: { photo: 'me.jpg', pieces: ['kappahl:1', 'kappahl:2'], endpoints: [DEFAULT_LOOK_ENDPOINT], model: false },
    });
  });

  it('accepts several endpoints and the 3D step', () => {
    const result = parseVerifyArgs([
      '--photo', 'me.jpg', '--pieces', 'kappahl:1',
      '--endpoint', 'fal-ai/nano-banana-2/edit', '--endpoint', 'fal-ai/bytedance/seedream/v4/edit', '--model',
    ]);
    expect(result).toEqual({
      ok: true,
      args: {
        photo: 'me.jpg',
        pieces: ['kappahl:1'],
        endpoints: ['fal-ai/nano-banana-2/edit', 'fal-ai/bytedance/seedream/v4/edit'],
        model: true,
      },
    });
  });

  it('refuses a missing photo or pieces', () => {
    expect(parseVerifyArgs(['--pieces', 'kappahl:1'])).toMatchObject({ ok: false, message: expect.stringContaining('--photo') });
    expect(parseVerifyArgs(['--photo', 'me.jpg'])).toMatchObject({ ok: false, message: expect.stringContaining('--pieces') });
  });

  it('refuses an endpoint the app does not use', () => {
    expect(parseVerifyArgs(['--photo', 'me.jpg', '--pieces', 'kappahl:1', '--endpoint', 'fal-ai/flux/dev'])).toMatchObject({
      ok: false,
      message: expect.stringContaining('fal-ai/flux/dev'),
    });
  });

  it('refuses an unknown flag instead of ignoring it', () => {
    expect(parseVerifyArgs(['--photo', 'me.jpg', '--pieces', 'kappahl:1', '--yes'])).toMatchObject({ ok: false });
  });
});

describe('plannedCostUSD', () => {
  it('adds one image per endpoint and the 3D model when asked', () => {
    const cost = plannedCostUSD({
      photo: 'me.jpg',
      pieces: ['kappahl:1'],
      endpoints: ['fal-ai/bytedance/seedream/v4/edit', 'fal-ai/nano-banana-2/edit', 'fal-ai/nano-banana-pro/edit'],
      model: true,
    });
    expect(cost).toBeCloseTo(0.03 + 0.08 + 0.15 + MODEL_ENDPOINT.priceUSD);
  });
});

describe('redactKey', () => {
  it('removes the key from any text', () => {
    expect(redactKey('failed with key abc123-secret:xyz', 'abc123-secret:xyz')).toBe('failed with key [key]');
  });

  it('leaves text alone when there is no key', () => {
    expect(redactKey('plain text', undefined)).toBe('plain text');
  });
});
