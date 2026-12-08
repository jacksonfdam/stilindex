import { describe, expect, it } from 'vitest';
import { clearLastPhoto, loadLastPhoto, saveLastPhoto, type PhotoStore, type SavedPhoto } from './saved-photo';

const photo = (): SavedPhoto => ({ blob: new Blob(['x'], { type: 'image/jpeg' }), width: 600, height: 800 });

/** An in-memory stand-in for the IndexedDB store. */
function memoryStore(): PhotoStore {
  let held: SavedPhoto | null = null;
  return {
    read: async () => held,
    write: async (value) => {
      held = value;
    },
    remove: async () => {
      held = null;
    },
  };
}

/** A store whose every operation fails. */
const brokenStore: PhotoStore = {
  read: async () => {
    throw new Error('blocked');
  },
  write: async () => {
    throw new Error('blocked');
  },
  remove: async () => {
    throw new Error('blocked');
  },
};

describe('saved photo', () => {
  it('saves a photo and loads it back', async () => {
    const store = memoryStore();
    await saveLastPhoto(photo(), store);
    const loaded = await loadLastPhoto(store);
    expect(loaded).toMatchObject({ width: 600, height: 800 });
    expect(loaded?.blob).toBeInstanceOf(Blob);
  });

  it('returns null when nothing is saved', async () => {
    expect(await loadLastPhoto(memoryStore())).toBeNull();
  });

  it('forgets the saved photo', async () => {
    const store = memoryStore();
    await saveLastPhoto(photo(), store);
    await clearLastPhoto(store);
    expect(await loadLastPhoto(store)).toBeNull();
  });

  it('never throws when the store is unavailable', async () => {
    await expect(saveLastPhoto(photo(), brokenStore)).resolves.toBeUndefined();
    await expect(loadLastPhoto(brokenStore)).resolves.toBeNull();
    await expect(clearLastPhoto(brokenStore)).resolves.toBeUndefined();
  });

  it('does nothing when there is no store at all', async () => {
    await expect(saveLastPhoto(photo(), null)).resolves.toBeUndefined();
    await expect(loadLastPhoto(null)).resolves.toBeNull();
  });
});
