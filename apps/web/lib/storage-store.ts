/**
 * A value kept in this browser's localStorage and readable through React's
 * `useSyncExternalStore`. The server and the first client render see the
 * fallback; the stored value takes over once the page is live, and other
 * tabs of the app stay in step through the `storage` event.
 */
export interface StorageStore<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  set: (next: T) => void;
}

/** localStorage, or null where it is missing or blocked (server, private windows, strict settings). */
export function browserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createStorageStore<T>(options: {
  key: string;
  fallback: T;
  load: (storage: Storage | null) => T;
  save: (storage: Storage | null, value: T) => void;
}): StorageStore<T> {
  const { key, fallback, load, save } = options;
  const listeners = new Set<() => void>();
  let cached: { value: T } | null = null;
  let watching = false;

  const emit = () => listeners.forEach((listener) => listener());
  const onStorage = (event: StorageEvent) => {
    if (event.key !== key) return;
    cached = null;
    emit();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (!watching) {
        window.addEventListener('storage', onStorage);
        watching = true;
      }
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      cached ??= { value: load(browserStorage()) };
      return cached.value;
    },
    getServerSnapshot: () => fallback,
    set(next) {
      cached = { value: next };
      save(browserStorage(), next);
      emit();
    },
  };
}
