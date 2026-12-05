'use client';

import { useSyncExternalStore } from 'react';
import {
  BUILDER_STORAGE_KEY,
  EMPTY_BUILDER,
  builderReducer,
  loadBuilder,
  saveBuilder,
  type BuilderAction,
  type BuilderState,
} from '@/lib/builder';
import { createStorageStore } from '@/lib/storage-store';

const builderStore = createStorageStore<BuilderState>({
  key: BUILDER_STORAGE_KEY,
  fallback: EMPTY_BUILDER,
  load: loadBuilder,
  save: saveBuilder,
});

const TRAY_COLLAPSED_KEY = 'stilindex.tray.collapsed';

const collapsedStore = createStorageStore<boolean>({
  key: TRAY_COLLAPSED_KEY,
  fallback: false,
  load: (storage) => {
    try {
      return storage?.getItem(TRAY_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  },
  save: (storage, value) => {
    try {
      storage?.setItem(TRAY_COLLAPSED_KEY, value ? '1' : '0');
    } catch {
      // Not remembered; the tray still opens and closes for this visit.
    }
  },
});

const dispatch = (action: BuilderAction): void => builderStore.set(builderReducer(builderStore.getSnapshot(), action));

const subscribeNever = () => () => {};

/** True once the page is live in the browser, false on the server and during hydration. */
const useIsClient = (): boolean =>
  useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

/** The look being built, shared by every component and remembered in this browser. */
export function useBuilder(): { state: BuilderState; dispatch: (action: BuilderAction) => void; ready: boolean } {
  const state = useSyncExternalStore(builderStore.subscribe, builderStore.getSnapshot, builderStore.getServerSnapshot);
  return { state, dispatch, ready: useIsClient() };
}

/** Whether the tray's pieces are hidden, remembered in this browser. */
export function useTrayCollapsed(): [boolean, (next: boolean) => void] {
  const collapsed = useSyncExternalStore(collapsedStore.subscribe, collapsedStore.getSnapshot, collapsedStore.getServerSnapshot);
  return [collapsed, collapsedStore.set];
}
