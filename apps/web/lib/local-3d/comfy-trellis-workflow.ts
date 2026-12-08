import template from './comfy-trellis-workflow.json';

/**
 * A TRELLIS.2 image-to-3D workflow for ComfyUI, in the server's prompt (API)
 * format, kept as a committed template. The sentinel strings below are filled
 * in per run by `applyTrellisWorkflow`. It is a STARTING POINT to adapt to the
 * nodes and model names in your own ComfyUI: the image-to-3D node's class name
 * (`%NODE%`) and the GLB export node differ between TRELLIS.2 packs (the
 * Apple-Silicon MLX packs, the MPS packs, and ComfyUI's native trellis2 all
 * name things differently). There is no bundled server to verify it against, so
 * change this JSON, not the code, to fit your setup. See docs/configuration.md.
 */

export interface TrellisWorkflowInputs {
  /** The uploaded reference image's filename, as ComfyUI returned it. */
  image: string;
  seed: number;
  /** The image-to-3D node's class name, from STILINDEX_COMFY_3D_NODE. */
  node: string;
}

/** Maps each sentinel to the input that replaces it. */
const SENTINELS: Record<string, keyof TrellisWorkflowInputs> = {
  '%IMAGE%': 'image',
  '%SEED%': 'seed',
  '%NODE%': 'node',
};

function fill(value: unknown, inputs: TrellisWorkflowInputs): unknown {
  if (typeof value === 'string') {
    const key = SENTINELS[value];
    return key ? inputs[key] : value;
  }
  if (Array.isArray(value)) return value.map((item) => fill(item, inputs));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item, inputs)]));
  }
  return value;
}

/** The workflow graph for one run, with every sentinel replaced. */
export function applyTrellisWorkflow(inputs: TrellisWorkflowInputs): Record<string, unknown> {
  return fill(template, inputs) as Record<string, unknown>;
}

export { template as trellisWorkflowTemplate };
