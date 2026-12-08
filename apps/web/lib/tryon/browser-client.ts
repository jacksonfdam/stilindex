'use client';

import { createFalClient } from '@fal-ai/client';
import { currentFalKey } from '@/components/tryon/useFalKey';
import { createFalProvider } from './fal-provider';
import { createLocalProvider, type LocalProvider } from './local-provider';
import type { TryOnProvider } from './provider';

let provider: TryOnProvider | null = null;

/**
 * The try-on provider for the browser. Every call goes to this app's own
 * /api/fal/proxy route, carrying the user's key, which the client reads at
 * the moment of each request. The client's warning about credentials in the
 * browser is silenced on purpose: the key is the user's own, in their own browser.
 */
export function browserTryOnProvider(): TryOnProvider {
  if (!provider) {
    const client = createFalClient({
      proxyUrl: '/api/fal/proxy',
      credentials: () => currentFalKey() ?? undefined,
      suppressLocalCredentialsWarning: true,
    });
    provider = createFalProvider({
      storage: { upload: (blob) => client.storage.upload(blob) },
      // The client types each endpoint's input; the provider builds and checks the input itself.
      subscribe: (endpoint, options) => client.subscribe(endpoint, options as Parameters<typeof client.subscribe>[1]),
      queue: { cancel: (endpoint, options) => client.queue.cancel(endpoint, options) },
    });
  }
  return provider;
}

let localProvider: LocalProvider | null = null;

/** The provider for the model on this computer: it talks only to this app's own server. */
export function browserLocalProvider(): LocalProvider {
  localProvider ??= createLocalProvider();
  return localProvider;
}
