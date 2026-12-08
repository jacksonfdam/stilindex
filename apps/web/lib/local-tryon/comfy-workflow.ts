import template from './comfy-workflow.json';

/**
 * A FLUX.2 [klein] 4B edit workflow for ComfyUI, in the server's prompt (API)
 * format, kept as a committed template. The sentinel strings below are filled
 * in per run by `applyWorkflow`. The graph uses the GGUF loader nodes and the
 * FLUX edit path (ReferenceLatent); it is a STARTING POINT to adapt to the
 * nodes and model names in your own ComfyUI — there is no bundled server to
 * verify it against, so a different ComfyUI build may need different class
 * names. Change this JSON, not the code, to fit your setup.
 */

export interface WorkflowInputs {
  prompt: string;
  width: number;
  height: number;
  seed: number;
  /** The uploaded reference image's filename, as ComfyUI returned it. */
  image: string;
  model: string;
  vae: string;
  clip: string;
}

/** Maps each sentinel to the input that replaces it. */
const SENTINELS: Record<string, keyof WorkflowInputs> = {
  '%PROMPT%': 'prompt',
  '%WIDTH%': 'width',
  '%HEIGHT%': 'height',
  '%SEED%': 'seed',
  '%IMAGE%': 'image',
  '%MODEL%': 'model',
  '%VAE%': 'vae',
  '%CLIP%': 'clip',
};

function fill(value: unknown, inputs: WorkflowInputs): unknown {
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
export function applyWorkflow(inputs: WorkflowInputs): Record<string, unknown> {
  return fill(template, inputs) as Record<string, unknown>;
}

export { template as workflowTemplate };
