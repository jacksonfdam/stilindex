import { describe, expect, it } from 'vitest';
import { applyWorkflow } from './comfy-workflow';

const inputs = {
  prompt: 'Dress the person.',
  width: 768,
  height: 1024,
  seed: 42,
  image: 'board.png',
  model: 'flux2-klein-4b-Q8_0.gguf',
  vae: 'flux2-vae.safetensors',
  clip: 'Qwen3-4B-Q4_K_M.gguf',
};

describe('applyWorkflow', () => {
  it('fills every sentinel with the run inputs', () => {
    const graph = applyWorkflow(inputs) as Record<string, { class_type: string; inputs: Record<string, unknown> }>;
    expect(graph['1']?.inputs.unet_name).toBe('flux2-klein-4b-Q8_0.gguf');
    expect(graph['2']?.inputs.clip_name).toBe('Qwen3-4B-Q4_K_M.gguf');
    expect(graph['3']?.inputs.vae_name).toBe('flux2-vae.safetensors');
    expect(graph['4']?.inputs.image).toBe('board.png');
    expect(graph['5']?.inputs.text).toBe('Dress the person.');
  });

  it('keeps width, height and seed as numbers', () => {
    const graph = applyWorkflow(inputs) as Record<string, { inputs: Record<string, unknown> }>;
    expect(graph['8']?.inputs.width).toBe(768);
    expect(graph['8']?.inputs.height).toBe(1024);
    expect(graph['9']?.inputs.seed).toBe(42);
  });

  it('leaves no sentinel behind and does not mutate the template', () => {
    const graph = applyWorkflow(inputs);
    expect(JSON.stringify(graph)).not.toContain('%');
    // A second call sees the same template, proving the first did not mutate it.
    expect(JSON.stringify(applyWorkflow(inputs))).toBe(JSON.stringify(graph));
  });

  it('keeps node wiring (array links) intact', () => {
    const graph = applyWorkflow(inputs) as Record<string, { inputs: Record<string, unknown> }>;
    expect(graph['9']?.inputs.model).toEqual(['1', 0]);
    expect(graph['11']?.inputs.images).toEqual(['10', 0]);
  });
});
