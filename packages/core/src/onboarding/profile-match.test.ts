import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, type StyleProfile } from '../index';
import { isSeededDefault, shouldShowOnboarding } from './profile-match';

const seeded = (): StyleProfile => ({ ...DEFAULT_PROFILE, id: 'seed' });

describe('isSeededDefault', () => {
  it('is true for the untouched seeded default', () => {
    expect(isSeededDefault(seeded())).toBe(true);
  });

  it('is false once a scalar field is edited', () => {
    expect(isSeededDefault({ ...seeded(), budgetMaxSEK: 9999 })).toBe(false);
  });

  it('is false once a tag array is edited', () => {
    expect(isSeededDefault({ ...seeded(), palette: ['blue'] })).toBe(false);
  });
});

describe('shouldShowOnboarding', () => {
  it('shows only for the lone untouched default that was not skipped', () => {
    const active = seeded();
    expect(shouldShowOnboarding({ active, profileCount: 1, skipped: false })).toBe(true);
  });

  it('does not show when other profiles exist', () => {
    const active = seeded();
    expect(shouldShowOnboarding({ active, profileCount: 2, skipped: false })).toBe(false);
  });

  it('does not show once skipped', () => {
    const active = seeded();
    expect(shouldShowOnboarding({ active, profileCount: 1, skipped: true })).toBe(false);
  });

  it('does not show when the active profile has been edited', () => {
    const active = { ...seeded(), styleTags: ['minimalist'] };
    expect(shouldShowOnboarding({ active, profileCount: 1, skipped: false })).toBe(false);
  });
});
