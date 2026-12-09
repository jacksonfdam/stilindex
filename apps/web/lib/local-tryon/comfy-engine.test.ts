import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import { ComfyError, type ComfyClient, type ComfyHistory, type ComfyImageRef } from './comfy-client';
import { comfyConfig, createComfyEngine, type ComfyConfig } from './comfy-engine';
import type { GenerateInput } from './engine';

const config: ComfyConfig = {
  url: 'http://127.0.0.1:8188',
  model: 'flux-2-klein-4b-Q8_0.gguf',
  vae: 'flux2-vae.safetensors',
  clip: 'qwen_3_4b.safetensors',
  loaderNode: 'UnetLoaderGGUF',
  loaderInput: 'unet_name',
};

/** A ComfyUI client stand-in; every method can be overridden per test. */
function fakeClient(overrides: Partial<ComfyClient> = {}): ComfyClient {
  return {
    systemStats: async () => ({ version: '0.3.40' }),
    modelsFor: async () => [config.model],
    uploadImage: async (filename): Promise<ComfyImageRef> => ({ filename, subfolder: '', type: 'input' }),
    queuePrompt: async () => ({ promptId: 'p1' }),
    history: async (): Promise<ComfyHistory | null> => ({ completed: true, images: [{ filename: 'out.png', subfolder: '', type: 'output' }] }),
    view: async () => new Uint8Array(await sharp({ create: { width: 8, height: 8, channels: 3, background: '#0a0' } }).png().toBuffer()),
    interrupt: async () => undefined,
    ...overrides,
  };
}

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'stilindex-comfy-'));
});

const png = (colour: string) => sharp({ create: { width: 40, height: 60, channels: 3, background: colour } }).png().toBuffer();

async function references(count: number): Promise<string[]> {
  const paths: string[] = [];
  for (let i = 0; i < count; i++) {
    const path = join(dir, `ref-${i}.png`);
    writeFileSync(path, await png(i === 0 ? '#eee' : '#357'));
    paths.push(path);
  }
  return paths;
}

const input = (overrides: Partial<GenerateInput> = {}): GenerateInput => ({
  references: [],
  layout: 'separate',
  order: ['top'],
  prompt: 'Dress the person.',
  size: { width: 768, height: 1024 },
  seed: 7,
  output: join(dir, 'out.png'),
  dir,
  signal: new AbortController().signal,
  ...overrides,
});

const engine = (client: ComfyClient) => createComfyEngine({ client, config, pollMs: 1, sleep: async () => undefined });

describe('comfyConfig', () => {
  it('defaults to a local server and the pinned klein files', () => {
    expect(comfyConfig({})).toMatchObject({ url: 'http://127.0.0.1:8188', model: 'flux-2-klein-4b-Q8_0.gguf' });
  });

  it('takes the server URL from the environment', () => {
    expect(comfyConfig({ STILINDEX_COMFY_URL: 'http://localhost:9000' }).url).toBe('http://localhost:9000');
  });
});

describe('comfy engine status', () => {
  it('is usable when the server answers and the model is present', async () => {
    expect(await engine(fakeClient()).status()).toEqual({ usable: true, untested: false, version: '0.3.40' });
  });

  it('is not-installed when ComfyUI is unreachable', async () => {
    const result = await engine(
      fakeClient({
        systemStats: async () => {
          throw new ComfyError('unreachable', 'down');
        },
      }),
    ).status();
    expect(result).toMatchObject({ usable: false, code: 'not-installed' });
    if (!result.usable) expect(result.message).toContain('127.0.0.1:8188');
  });

  it('is broken when the model is not loaded in ComfyUI', async () => {
    const result = await engine(fakeClient({ modelsFor: async () => ['something-else.gguf'] })).status();
    expect(result).toMatchObject({ usable: false, code: 'broken' });
    if (!result.usable) expect(result.message).toContain('flux-2-klein-4b-Q8_0.gguf');
  });

  it('does not block when the loader node class is unknown', async () => {
    expect(await engine(fakeClient({ modelsFor: async () => [] })).status()).toMatchObject({ usable: true });
  });
});

describe('comfy engine generate', () => {
  it('uploads one board, queues the workflow and writes the finished image', async () => {
    let uploadedBytes = 0;
    let queued: Record<string, { inputs: Record<string, unknown> }> | undefined;
    const client = fakeClient({
      uploadImage: async (filename, bytes) => {
        uploadedBytes = bytes.length;
        return { filename, subfolder: '', type: 'input' };
      },
      queuePrompt: async (graph) => {
        queued = graph as typeof queued;
        return { promptId: 'p9' };
      },
    });
    await engine(client).generate(input({ references: await references(2) }));
    expect(uploadedBytes).toBeGreaterThan(0);
    expect(queued?.['5']?.inputs.text).toBe('Dress the person.');
    expect(queued?.['9']?.inputs.seed).toBe(7);
    expect(readFileSync(join(dir, 'out.png')).length).toBeGreaterThan(0);
  });

  it('waits through empty history until the run is done', async () => {
    const answers: (ComfyHistory | null)[] = [null, { completed: false, images: [] }, { completed: true, images: [{ filename: 'out.png', subfolder: '', type: 'output' }] }];
    let call = 0;
    const client = fakeClient({ history: async () => answers[Math.min(call++, answers.length - 1)]! });
    await engine(client).generate(input({ references: await references(1) }));
    expect(call).toBeGreaterThanOrEqual(3);
  });

  it('fails with bad-answer when ComfyUI finishes without an image', async () => {
    const client = fakeClient({ history: async () => ({ completed: true, images: [] }) });
    await expect(engine(client).generate(input({ references: await references(1) }))).rejects.toMatchObject({ code: 'bad-answer' });
  });

  it('maps an unreachable server to local-missing', async () => {
    const client = fakeClient({
      uploadImage: async () => {
        throw new ComfyError('unreachable', 'down');
      },
    });
    await expect(engine(client).generate(input({ references: await references(1) }))).rejects.toMatchObject({ code: 'local-missing' });
  });

  it('interrupts and stops when the run is cancelled', async () => {
    const controller = new AbortController();
    let interrupted = false;
    const client = fakeClient({
      interrupt: async () => {
        interrupted = true;
      },
      history: async () => {
        controller.abort();
        return { completed: false, images: [] };
      },
    });
    await expect(engine(client).generate(input({ references: await references(1), signal: controller.signal }))).rejects.toMatchObject({ code: 'timeout' });
    expect(interrupted).toBe(true);
  });
});
