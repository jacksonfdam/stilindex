/**
 * The fal.ai endpoints the studio may call, with the prices published on
 * their model pages on 2026-12-05. Prices are for the estimate shown before a
 * run; fal bills the user's own account at whatever it charges.
 */

export interface LookEndpoint {
  id: string;
  label: string;
  /** Person photo plus pieces must fit within this. */
  maxInputImages: number;
  pricePerImageUSD: number;
}

export const LOOK_ENDPOINTS: readonly LookEndpoint[] = [
  { id: 'fal-ai/bytedance/seedream/v4/edit', label: 'Seedream 4 (fast, cheapest)', maxInputImages: 10, pricePerImageUSD: 0.03 },
  { id: 'fal-ai/nano-banana-2/edit', label: 'Nano Banana 2', maxInputImages: 14, pricePerImageUSD: 0.08 },
  { id: 'fal-ai/nano-banana-pro/edit', label: 'Nano Banana Pro (highest quality)', maxInputImages: 14, pricePerImageUSD: 0.15 },
];

export const DEFAULT_LOOK_ENDPOINT = 'fal-ai/bytedance/seedream/v4/edit';

/** The model on this computer. It is never a fal.ai endpoint, so the proxy never forwards it. */
export const LOCAL_LOOK_ENDPOINT = 'local:flux2-klein-4b';

export const MODEL_ENDPOINT = { id: 'fal-ai/trellis-2', label: 'Trellis 2', priceUSD: 0.3 } as const;

/** The 3D model built on this computer (Modly). Never a fal.ai endpoint, so the proxy never forwards it. */
export const LOCAL_MODEL_ENDPOINT = 'local:modly';

/** Everything the local proxy forwards. Any other endpoint is refused. */
export const ALLOWED_ENDPOINTS: string[] = [...LOOK_ENDPOINTS.map((endpoint) => endpoint.id), MODEL_ENDPOINT.id];

export const lookEndpoint = (id: string): LookEndpoint | undefined => LOOK_ENDPOINTS.find((endpoint) => endpoint.id === id);
