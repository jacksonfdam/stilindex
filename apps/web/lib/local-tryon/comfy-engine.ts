import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { applyWorkflow } from './comfy-workflow';
import { ComfyError, createComfyClient, type ComfyClient } from './comfy-client';
import { EngineError, type GenerateInput, type LocalEngine } from './engine';
import type { LocalStatus } from './status';

/** Where the local ComfyUI server is and what model files the workflow asks it for. */
export interface ComfyConfig {
  url: string;
  model: string;
  vae: string;
  clip: string;
  /** The loader node and its input, used to check the model is present. */
  loaderNode: string;
  loaderInput: string;
}

/** The ComfyUI settings, from the environment, defaulting to a local server and the pinned klein files. */
export function comfyConfig(env: Record<string, string | undefined> = process.env): ComfyConfig {
  return {
    url: env.STILINDEX_COMFY_URL || 'http://127.0.0.1:8188',
    model: env.STILINDEX_COMFY_MODEL || 'flux-2-klein-4b-Q8_0.gguf',
    vae: env.STILINDEX_COMFY_VAE || 'flux2-vae.safetensors',
    clip: env.STILINDEX_COMFY_CLIP || 'qwen_3_4b.safetensors',
    loaderNode: env.STILINDEX_COMFY_LOADER_NODE || 'UnetLoaderGGUF',
    loaderInput: env.STILINDEX_COMFY_LOADER_INPUT || 'unet_name',
  };
}

export interface ComfyEngineDeps {
  client: ComfyClient;
  config: ComfyConfig;
  /** How often to ask ComfyUI whether the run is done. */
  pollMs?: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

const BOARD_WIDTH = 768;

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

/**
 * Stacks the reference images (the person first, then the pieces or their
 * grid) into one tall board on white, so the workflow needs only a single
 * reference image whatever the number of pieces.
 */
async function composeBoard(paths: string[]): Promise<Uint8Array> {
  const tiles = await Promise.all(
    paths.map(async (path) => {
      const buffer = await sharp(path).resize({ width: BOARD_WIDTH }).flatten({ background: '#ffffff' }).png().toBuffer();
      const meta = await sharp(buffer).metadata();
      return { buffer, height: meta.height ?? 0 };
    }),
  );
  const totalHeight = tiles.reduce((sum, tile) => sum + tile.height, 0) || 1;
  let top = 0;
  const composite = tiles.map((tile) => {
    const layer = { input: tile.buffer, left: 0, top };
    top += tile.height;
    return layer;
  });
  const board = await sharp({ create: { width: BOARD_WIDTH, height: totalHeight, channels: 3, background: '#ffffff' } })
    .composite(composite)
    .png()
    .toBuffer();
  return new Uint8Array(board);
}

const asEngineError = (error: unknown): EngineError => {
  if (error instanceof EngineError) return error;
  if (error instanceof ComfyError) {
    if (error.code === 'unreachable') return new EngineError('local-missing', 'ComfyUI is no longer reachable on this computer. Is it still running?');
    return new EngineError('bad-answer', 'ComfyUI could not finish the try-on.');
  }
  return new EngineError('bad-answer', 'The model on this computer could not be run.');
};

async function status(deps: ComfyEngineDeps): Promise<LocalStatus> {
  const { client, config } = deps;
  let version: string | null;
  try {
    version = (await client.systemStats()).version;
  } catch (error) {
    if (error instanceof ComfyError && error.code === 'unreachable') {
      return { usable: false, code: 'not-installed', message: `ComfyUI is not reachable at ${config.url}. Start ComfyUI (with the FLUX.2 klein model) and reload.` };
    }
    return { usable: false, code: 'broken', message: 'ComfyUI answered, but not as expected. Check the server and reload.' };
  }

  // When the loader node is present, confirm the model is installed. An unknown node class gives no list; do not block on it.
  const models = await client.modelsFor(config.loaderNode, config.loaderInput).catch(() => [] as string[]);
  if (models.length > 0 && !models.includes(config.model)) {
    return { usable: false, code: 'broken', message: `ComfyUI is running but the model ${config.model} was not found. Put it in ComfyUI's models folder.` };
  }
  return { usable: true, untested: false, version: version ?? 'ComfyUI' };
}

async function generate(deps: ComfyEngineDeps, input: GenerateInput): Promise<void> {
  const { client, config } = deps;
  const pollMs = deps.pollMs ?? 1_500;
  const sleep = deps.sleep ?? defaultSleep;

  const stopIfAborted = async () => {
    if (input.signal.aborted) {
      await client.interrupt().catch(() => undefined);
      throw new EngineError('timeout', 'The run was stopped.');
    }
  };

  try {
    const board = await composeBoard(input.references);
    await stopIfAborted();
    const uploaded = await client.uploadImage(`stilindex-${randomUUID()}.png`, board, input.signal);
    const graph = applyWorkflow({
      prompt: input.prompt,
      width: input.size.width,
      height: input.size.height,
      seed: input.seed,
      image: uploaded.filename,
      model: config.model,
      vae: config.vae,
      clip: config.clip,
    });
    const { promptId } = await client.queuePrompt(graph, randomUUID(), input.signal);

    for (;;) {
      await stopIfAborted();
      await sleep(pollMs, input.signal);
      await stopIfAborted();
      const history = await client.history(promptId);
      if (!history) continue;
      if (history.images.length === 0) {
        if (history.completed) throw new EngineError('bad-answer', 'ComfyUI finished without an image.');
        continue;
      }
      const image = await client.view(history.images[0]!, input.signal);
      writeFileSync(input.output, image);
      return;
    }
  } catch (error) {
    if (input.signal.aborted) throw new EngineError('timeout', 'The run was stopped.');
    throw asEngineError(error);
  }
}

/** The engine that drives a local ComfyUI server. */
export function createComfyEngine(deps: ComfyEngineDeps): LocalEngine {
  return {
    status: () => status(deps),
    generate: (input) => generate(deps, input),
  };
}

/** The ComfyUI engine wired to the configured local server. */
export function realComfyEngine(): LocalEngine {
  const config = comfyConfig();
  return createComfyEngine({ client: createComfyClient({ baseUrl: config.url }), config });
}
