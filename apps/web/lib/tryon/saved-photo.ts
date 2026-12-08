'use client';

/**
 * Remembers the last full-body photo the user prepared in the studio, so a
 * later look can reuse it instead of asking for an upload every time. It lives
 * only in this browser (IndexedDB), never on a server; every access is wrapped
 * so a blocked or private-mode store can never break the studio.
 */

export interface SavedPhoto {
  blob: Blob;
  width: number;
  height: number;
}

/** The small backend the module reads and writes. Swapped for an in-memory one in tests. */
export interface PhotoStore {
  read(): Promise<SavedPhoto | null>;
  write(photo: SavedPhoto): Promise<void>;
  remove(): Promise<void>;
}

const DB_NAME = 'stilindex';
const STORE = 'tryon-photo';
const KEY = 'last';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened.'));
  });
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const request = work(db.transaction(STORE, mode).objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
      }),
  );
}

/** The IndexedDB-backed store used in the browser. */
export function indexedDbPhotoStore(): PhotoStore {
  return {
    read: () => run<SavedPhoto | undefined>('readonly', (store) => store.get(KEY)).then((value) => value ?? null),
    write: (photo) => run('readwrite', (store) => store.put(photo, KEY)).then(() => undefined),
    remove: () => run('readwrite', (store) => store.delete(KEY)).then(() => undefined),
  };
}

const defaultStore = (): PhotoStore | null => {
  try {
    if (typeof indexedDB === 'undefined') return null;
    return indexedDbPhotoStore();
  } catch {
    return null;
  }
};

/** Saves the photo for next time; silently does nothing if the store is unavailable. */
export async function saveLastPhoto(photo: SavedPhoto, store: PhotoStore | null = defaultStore()): Promise<void> {
  try {
    await store?.write(photo);
  } catch {
    // A full or blocked store just means no reuse next time.
  }
}

/** The saved photo, or null when there is none or the store cannot be read. */
export async function loadLastPhoto(store: PhotoStore | null = defaultStore()): Promise<SavedPhoto | null> {
  try {
    return (await store?.read()) ?? null;
  } catch {
    return null;
  }
}

/** Forgets the saved photo. */
export async function clearLastPhoto(store: PhotoStore | null = defaultStore()): Promise<void> {
  try {
    await store?.remove();
  } catch {
    // Nothing to do; the next save overwrites it anyway.
  }
}
