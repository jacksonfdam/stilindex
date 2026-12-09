import { describe, expect, it } from 'vitest';
import { classifyHunyuanFailure, hunyuanArgs } from './hunyuan-cli';

describe('hunyuanArgs', () => {
  it('passes image, output and repo, with a default seed of 0', () => {
    expect(hunyuanArgs({ image: '/in.png', output: '/out.glb', repo: '/hy' })).toEqual([
      '--image', '/in.png', '--output', '/out.glb', '--repo', '/hy', '--seed', '0',
    ]);
  });

  it('passes the given seed', () => {
    expect(hunyuanArgs({ image: '/in.png', output: '/out.glb', repo: '/hy', seed: 7 })).toContain('7');
  });
});

describe('classifyHunyuanFailure', () => {
  it('maps an out-of-memory message to local-memory', () => {
    expect(classifyHunyuanFailure('', 'Failed to allocate private MTLBuffer', 1)).toMatchObject({ code: 'local-memory' });
  });

  it('maps a broken-install exit code to local-missing', () => {
    expect(classifyHunyuanFailure('', 'hunyuan: cannot import the Hunyuan3D install', 3)).toMatchObject({ code: 'local-missing' });
  });

  it('maps anything else to bad-answer with the exit code', () => {
    expect(classifyHunyuanFailure('', 'boom', 1)).toEqual({ code: 'bad-answer', message: expect.stringContaining('exit code 1') });
  });
});
