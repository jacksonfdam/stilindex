import { describe, expect, it } from 'vitest';
import { applyTrellisWorkflow, trellisWorkflowTemplate } from './comfy-trellis-workflow';
import { comfyTrellisConfig } from './comfy-trellis-config';

describe('applyTrellisWorkflow', () => {
  it('replaces every sentinel with its input', () => {
    const graph = applyTrellisWorkflow({ image: 'look.png', seed: 42, node: 'TrellisLoader' });
    const text = JSON.stringify(graph);
    expect(text).not.toMatch(/%IMAGE%|%SEED%|%NODE%/);
    expect(text).toContain('look.png');
    expect(text).toContain('TrellisLoader');
    expect(text).toContain('42');
  });

  it('leaves the template itself untouched (no shared mutation)', () => {
    const before = JSON.stringify(trellisWorkflowTemplate);
    applyTrellisWorkflow({ image: 'a.png', seed: 1, node: 'N' });
    expect(JSON.stringify(trellisWorkflowTemplate)).toBe(before);
  });

  it('keeps the seed a number, not the string "%SEED%"', () => {
    const graph = applyTrellisWorkflow({ image: 'a.png', seed: 7, node: 'N' }) as Record<string, { inputs?: Record<string, unknown> }>;
    const seeds = Object.values(graph)
      .map((node) => node.inputs?.seed)
      .filter((value) => value !== undefined);
    expect(seeds).toContain(7);
  });
});

describe('comfyTrellisConfig', () => {
  it('defaults to a local ComfyUI, a GLB output, and a named node', () => {
    const config = comfyTrellisConfig({});
    expect(config.url).toBe('http://127.0.0.1:8188');
    expect(config.outputExt).toBe('.glb');
    expect(config.node.length).toBeGreaterThan(0);
    expect(config.input.length).toBeGreaterThan(0);
  });

  it('reads the environment overrides', () => {
    const config = comfyTrellisConfig({
      STILINDEX_COMFY_URL: 'http://10.0.0.2:9000',
      STILINDEX_COMFY_3D_NODE: 'MyTrellis',
      STILINDEX_COMFY_3D_INPUT: 'ckpt_name',
      STILINDEX_COMFY_3D_OUTPUT_EXT: '.ply',
    });
    expect(config).toEqual({ url: 'http://10.0.0.2:9000', node: 'MyTrellis', input: 'ckpt_name', outputExt: '.ply' });
  });
});
