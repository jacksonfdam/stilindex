/** Where the user's ComfyUI is and which TRELLIS.2 node the 3D workflow uses. */
export interface ComfyTrellisConfig {
  url: string;
  /** The image-to-3D loader/pipeline node class, checked for presence and put in the workflow. */
  node: string;
  /** The loader node's model input, used to check a model is installed. */
  input: string;
  /** The extension of the file the workflow exports (a GLB by default). */
  outputExt: string;
}

/**
 * The ComfyUI 3D settings, from the environment, defaulting to a local server
 * and a common TRELLIS.2 node. `STILINDEX_COMFY_URL` is shared with the 2D
 * ComfyUI engine; the node/input names differ per TRELLIS.2 pack, so they are
 * overridable (see docs/configuration.md).
 */
export function comfyTrellisConfig(env: Record<string, string | undefined> = process.env): ComfyTrellisConfig {
  return {
    url: env.STILINDEX_COMFY_URL || 'http://127.0.0.1:8188',
    node: env.STILINDEX_COMFY_3D_NODE || 'TrellisImageTo3D',
    input: env.STILINDEX_COMFY_3D_INPUT || 'model',
    outputExt: env.STILINDEX_COMFY_3D_OUTPUT_EXT || '.glb',
  };
}
