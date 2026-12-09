import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifySdFailure, sdArgs } from './sd-cli';

const HELP = readFileSync(join(import.meta.dirname, 'fixtures/sd-cli-help.txt'), 'utf8');

const args = sdArgs({
  files: { diffusion: '/m/d.gguf', textEncoder: '/m/t.gguf', vae: '/m/v.safetensors' },
  references: ['/r/person.png', '/r/piece-1.png'],
  prompt: 'Image 1 is the person.',
  size: { width: 768, height: 1024 },
  seed: 1234,
  output: '/r/out.png',
});

const valueOf = (flag: string) => args[args.indexOf(flag) + 1];

describe('sdArgs', () => {
  it('passes the model files, references and fixed settings', () => {
    expect(valueOf('--diffusion-model')).toBe('/m/d.gguf');
    expect(valueOf('--vae')).toBe('/m/v.safetensors');
    expect(valueOf('--llm')).toBe('/m/t.gguf');
    expect(args.filter((arg, i) => args[i - 1] === '-r')).toEqual(['/r/person.png', '/r/piece-1.png']);
    expect(valueOf('-p')).toBe('Image 1 is the person.');
    expect(valueOf('--cfg-scale')).toBe('1.0');
    expect(valueOf('--steps')).toBe('4');
    expect(valueOf('--sampling-method')).toBe('euler');
    expect(args).toContain('--offload-to-cpu');
    expect(valueOf('-W')).toBe('768');
    expect(valueOf('-H')).toBe('1024');
    expect(valueOf('-s')).toBe('1234');
    expect(valueOf('-o')).toBe('/r/out.png');
  });

  it('uses only options the pinned sd-cli knows', () => {
    for (const flag of args.filter((arg) => arg.startsWith('-'))) {
      expect(HELP, flag).toMatch(new RegExp(`(^|[\\s,])${flag.replace(/[-]/g, '\\-')}([\\s,]|$)`, 'm'));
    }
  });
});

describe('classifySdFailure', () => {
  it('recognises running out of memory', () => {
    for (const stderr of ['ggml_metal: out of memory', 'failed to allocate buffer', 'MTLBuffer allocation failed', 'ErrorOutOfDeviceMemory']) {
      expect(classifySdFailure(stderr, 1).code, stderr).toBe('local-memory');
    }
  });

  it('recognises missing model files', () => {
    expect(classifySdFailure('No such file or directory', 1).code).toBe('local-missing');
    expect(classifySdFailure('failed to load model', 1).code).toBe('local-missing');
  });

  it('treats anything else as a bad answer', () => {
    const failure = classifySdFailure('segmentation fault', 139);
    expect(failure.code).toBe('bad-answer');
    expect(failure.message).toContain('139');
  });
});
