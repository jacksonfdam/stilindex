import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComfyError, type ComfyClient, type ComfyFileRef, type ComfyHistory } from './comfy-client';
import { comfyTrellisConfig } from './comfy-trellis-config';
import { createComfyTrellisEngine, defaultSleep } from './comfy-trellis-engine';
import { Model3dError } from './engine';

const GLB: ComfyFileRef = { filename: 'model.glb', subfolder: '3d', type: 'output' };

/** A ComfyClient stub whose behaviour each test fills in. */
function fakeClient(over: Partial<ComfyClient> = {}): ComfyClient {
  return {
    systemStats: async () => ({ version: '0.3.0' }),
    modelsFor: async () => ['trellis2-4b.safetensors'],
    uploadImage: async (filename) => ({ filename, subfolder: '', type: 'input' }),
    queuePrompt: async () => ({ promptId: 'p1' }),
    history: async (): Promise<ComfyHistory | null> => ({ completed: true, files: [GLB] }),
    view: async () => new Uint8Array([1, 2, 3, 4]),
    interrupt: async () => undefined,
    ...over,
  };
}

const config = comfyTrellisConfig({});
const nap = async () => undefined;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'trellis-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('comfy-trellis-engine status', () => {
  it('is offline when ComfyUI does not answer', async () => {
    const engine = createComfyTrellisEngine({ client: fakeClient({ systemStats: async () => { throw new ComfyError('unreachable', 'down'); } }), config });
    expect(await engine.status()).toEqual({ usable: false, code: 'offline', message: expect.any(String) });
  });

  it('reports no-model when the node offers no model', async () => {
    const engine = createComfyTrellisEngine({ client: fakeClient({ modelsFor: async () => [] }), config });
    expect(await engine.status()).toMatchObject({ usable: false, code: 'no-model' });
  });

  it('is usable when the server answers and a model is present', async () => {
    const engine = createComfyTrellisEngine({ client: fakeClient(), config });
    expect(await engine.status()).toEqual({ usable: true });
  });
});

describe('defaultSleep', () => {
  it('removes its abort listener when the timer fires, so a long poll does not leak listeners', async () => {
    const listeners = new Set<unknown>();
    const signal = {
      aborted: false,
      addEventListener: (_type: string, fn: unknown) => listeners.add(fn),
      removeEventListener: (_type: string, fn: unknown) => listeners.delete(fn),
    } as unknown as AbortSignal;
    await defaultSleep(0, signal);
    expect(listeners.size).toBe(0);
  });
});

describe('comfy-trellis-engine generate', () => {
  const input = (signal: AbortSignal) => ({ image: join(dir, 'in.png'), output: join(dir, 'out.glb'), dir, signal });

  beforeEach(() => {
    // a look image on disk for the engine to upload
    writeFileSync(join(dir, 'in.png'), new Uint8Array([9, 9]));
  });

  it('writes the GLB the server returns', async () => {
    const engine = createComfyTrellisEngine({ client: fakeClient(), config, sleep: nap, seed: () => 7 });
    const controller = new AbortController();
    await engine.generate(input(controller.signal));
    expect(new Uint8Array(readFileSync(join(dir, 'out.glb')))).toEqual(new Uint8Array([1, 2, 3, 4]));
  });

  it('interrupts and times out when the run is aborted before a GLB appears', async () => {
    const interrupt = vi.fn(async () => undefined);
    const engine = createComfyTrellisEngine({
      client: fakeClient({ history: async () => ({ completed: false, files: [] }), interrupt }),
      config,
      sleep: nap,
    });
    const controller = new AbortController();
    controller.abort();
    await expect(engine.generate(input(controller.signal))).rejects.toMatchObject({ code: 'timeout' });
    expect(interrupt).toHaveBeenCalled();
  });

  it('fails when the run finishes without a GLB', async () => {
    const engine = createComfyTrellisEngine({ client: fakeClient({ history: async () => ({ completed: true, files: [] }) }), config, sleep: nap });
    await expect(engine.generate(input(new AbortController().signal))).rejects.toMatchObject({ code: 'bad-answer' });
  });

  it('fails when the server writes an empty GLB', async () => {
    const engine = createComfyTrellisEngine({ client: fakeClient({ view: async () => new Uint8Array() }), config, sleep: nap });
    await expect(engine.generate(input(new AbortController().signal))).rejects.toBeInstanceOf(Model3dError);
  });
});
