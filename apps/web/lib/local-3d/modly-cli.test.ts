import { describe, expect, it } from 'vitest';
import { classifyModlyFailure, modlyArgs } from './modly-cli';

describe('modlyArgs', () => {
  it('builds a glb generate for the auto model with no base url', () => {
    expect(modlyArgs({ image: '/in.png', output: '/out.glb', model: 'auto' })).toEqual([
      'generate',
      '--image',
      '/in.png',
      '--output',
      '/out.glb',
      '--format',
      'glb',
      '--model',
      'auto',
    ]);
  });

  it('prepends the base url as a global flag and passes a named model', () => {
    expect(
      modlyArgs({ image: '/in.png', output: '/out.glb', model: 'triposg', baseUrl: 'http://127.0.0.1:8765' }),
    ).toEqual([
      '--base-url',
      'http://127.0.0.1:8765',
      'generate',
      '--image',
      '/in.png',
      '--output',
      '/out.glb',
      '--format',
      'glb',
      '--model',
      'triposg',
    ]);
  });
});

describe('classifyModlyFailure', () => {
  it('reads API_UNAVAILABLE from the CLI JSON as a missing backend', () => {
    const stdout = '{"ok":false,"code":"API_UNAVAILABLE","message":"Cannot reach Modly API"}';
    expect(classifyModlyFailure(stdout, '', 1)).toMatchObject({ code: 'local-missing' });
  });

  it('maps an out-of-memory error to local-memory', () => {
    expect(classifyModlyFailure('', 'RuntimeError: MPS backend out of memory', 1)).toMatchObject({
      code: 'local-memory',
    });
  });

  it('falls back to bad-answer with the exit code', () => {
    const result = classifyModlyFailure('', 'something else broke', 1);
    expect(result.code).toBe('bad-answer');
    expect(result.message).toContain('1');
  });
});
