import { afterEach, expect, it, vi } from 'vitest';
import { realExec } from './exec';

afterEach(() => vi.unstubAllEnvs());

const childEnv = async (extra?: Record<string, string>): Promise<Record<string, string>> => {
  const { stdout } = await realExec(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(process.env))'], { timeoutMs: 10_000, maxBytes: 1_000_000, env: extra });
  return JSON.parse(stdout) as Record<string, string>;
};

it('gives a child process only what it needs to run, never the worker’s credentials', async () => {
  vi.stubEnv('CLOUDFLARE_API_TOKEN', 'cf-secret');
  vi.stubEnv('OPENAI_API_KEY', 'sk-secret');
  vi.stubEnv('BROWSER_USE_API_KEY', 'bu-secret');
  vi.stubEnv('SOME_UNRELATED_SECRET', 'x');
  const env = await childEnv();
  expect(env.PATH).toBe(process.env.PATH);
  expect(JSON.stringify(env)).not.toMatch(/cf-secret|sk-secret|bu-secret/);
  expect(env.SOME_UNRELATED_SECRET).toBeUndefined();
});

it('passes the extras it is given', async () => {
  expect((await childEnv({ OPENAI_API_KEY: 'sk-only-for-this-child' })).OPENAI_API_KEY).toBe('sk-only-for-this-child');
});

it('stops a running program when its signal is aborted', async () => {
  const controller = new AbortController();
  const started = Date.now();
  setTimeout(() => controller.abort(), 100);
  const error = await realExec('sleep', ['5'], { timeoutMs: 10_000, maxBytes: 1_000, signal: controller.signal }).catch((caught: unknown) => caught);
  expect(error).toMatchObject({ name: 'RunnerError', code: 'cancelled' });
  expect(Date.now() - started).toBeLessThan(3_000);
});
