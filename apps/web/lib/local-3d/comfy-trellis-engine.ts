import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { ComfyError, createComfyClient, type ComfyClient } from './comfy-client';
import { comfyTrellisConfig, type ComfyTrellisConfig } from './comfy-trellis-config';
import { applyTrellisWorkflow } from './comfy-trellis-workflow';
import { Model3dError, type Local3dEngine, type Model3dInput } from './engine';
import type { Local3dStatus } from './status';

const DEFAULT_POLL_MS = 1500;
const OFFLINE: Local3dStatus = { usable: false, code: 'offline', message: 'Start ComfyUI, then reload.' };

export interface ComfyTrellisEngineDeps {
  client: ComfyClient;
  config: ComfyTrellisConfig;
  /** How often to ask ComfyUI whether the build is done. */
  pollMs?: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** The seed for one build; a fresh random one by default. */
  seed?: () => number;
}

export const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

async function computeStatus(deps: ComfyTrellisEngineDeps): Promise<Local3dStatus> {
  try {
    await deps.client.systemStats();
  } catch {
    return OFFLINE;
  }
  let models: string[];
  try {
    models = await deps.client.modelsFor(deps.config.node, deps.config.input);
  } catch {
    return { usable: false, code: 'no-model', message: `Add the ${deps.config.node} TRELLIS.2 node to ComfyUI.` };
  }
  if (models.length === 0) {
    return { usable: false, code: 'no-model', message: 'Install a TRELLIS.2 image-to-3D model in ComfyUI.' };
  }
  return { usable: true };
}

async function generate(deps: ComfyTrellisEngineDeps, input: Model3dInput): Promise<void> {
  const sleep = deps.sleep ?? defaultSleep;
  const pollMs = deps.pollMs ?? DEFAULT_POLL_MS;
  const seed = deps.seed ?? (() => Math.floor(Math.random() * 1_000_000_000));
  const clientId = randomUUID();

  const stopped = (): never => {
    void deps.client.interrupt();
    throw new Model3dError('timeout', 'The build was stopped.');
  };

  try {
    if (input.signal.aborted) stopped();

    const image = readFileSync(input.image);
    const ref = await deps.client.uploadImage(basename(input.image), image, input.signal);
    const graph = applyTrellisWorkflow({ image: ref.filename, seed: seed(), node: deps.config.node });
    const { promptId } = await deps.client.queuePrompt(graph, clientId, input.signal);

    for (;;) {
      if (input.signal.aborted) stopped();
      const history = await deps.client.history(promptId);
      const file = history?.files.find((entry) => entry.filename.endsWith(deps.config.outputExt));
      if (file) {
        const bytes = await deps.client.view(file, input.signal);
        if (bytes.length === 0) throw new Model3dError('bad-answer', 'ComfyUI returned an empty 3D model.');
        writeFileSync(input.output, bytes);
        return;
      }
      if (history?.completed) throw new Model3dError('bad-answer', 'ComfyUI finished without a 3D model.');
      await sleep(pollMs, input.signal);
    }
  } catch (error) {
    if (error instanceof Model3dError) throw error;
    if (input.signal.aborted) stopped();
    if (error instanceof ComfyError && error.code === 'unreachable') {
      throw new Model3dError('local-missing', 'Start ComfyUI, then try again.');
    }
    throw new Model3dError('bad-answer', 'ComfyUI could not build the 3D model.');
  }
}

/** An engine driving a configured ComfyUI install running TRELLIS.2. */
export function createComfyTrellisEngine(deps: ComfyTrellisEngineDeps): Local3dEngine {
  return {
    status: () => computeStatus(deps),
    generate: (input) => generate(deps, input),
  };
}

/** The ComfyUI TRELLIS.2 engine wired to the real machine. Env is read on each call, not captured. */
export function realComfyTrellisEngine(): Local3dEngine {
  const deps = (): ComfyTrellisEngineDeps => {
    const config = comfyTrellisConfig();
    return { client: createComfyClient({ baseUrl: config.url }), config };
  };
  return {
    status: () => computeStatus(deps()),
    generate: (input) => generate(deps(), input),
  };
}
