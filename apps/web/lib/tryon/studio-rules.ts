import type { LocalStatus } from '@/lib/local-tryon/status';
import { LOCAL_LOOK_ENDPOINT, lookEndpoint } from './endpoints';

export interface StepRules {
  isLocal: boolean;
  /** A fal.ai key is needed only for fal.ai models. */
  needsKey: boolean;
  canDress: boolean;
  /** What is still missing, for the line under the Dress button. */
  missing: string;
  costLabel: string;
  /** The local model with four or more pieces: on the real check it applied only one or two of them. */
  fullLookWarning: boolean;
}

/** Where the agreement for one kind of model is remembered: the two promise different things. */
export function consentStorageKey(isLocal: boolean): string {
  return `stilindex.tryon.consent.${isLocal ? 'local' : 'fal'}`;
}

const FULL_LOOK_PIECES = 4;

/** What the studio's steps need for the chosen model. */
export function stepRules(input: {
  endpoint: string;
  local: LocalStatus | null;
  hasKey: boolean;
  agreed: boolean;
  hasPhoto: boolean;
  busy: boolean;
  pieceCount: number;
}): StepRules {
  const isLocal = input.endpoint === LOCAL_LOOK_ENDPOINT;
  const needsKey = !isLocal;
  const local = input.local;
  let missing = '';
  if (isLocal && !local) missing = 'Checking local try-on…';
  else if (isLocal && local && !local.usable) missing = local.message;
  else if (needsKey && !input.hasKey) missing = 'Needs your key.';
  else if (!input.hasPhoto) missing = 'Needs a photo.';
  else if (!input.agreed) missing = 'Needs your agreement above.';

  return {
    isLocal,
    needsKey,
    canDress: missing === '' && !input.busy,
    missing,
    costLabel: isLocal ? 'Free' : `$${(lookEndpoint(input.endpoint)?.pricePerImageUSD ?? 0).toFixed(2)}`,
    fullLookWarning: isLocal && input.pieceCount >= FULL_LOOK_PIECES,
  };
}
