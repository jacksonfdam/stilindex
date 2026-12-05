import type { RunnerId, RunnerStatus } from '@stilindex/core';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Exec, ExecResult } from '../exec';
import { RunnerError } from '../types';
import { agentBrowserRunner } from './agent-browser';
import { browserUseRunner } from './browser-use';
import { cloudflareRunner } from './cloudflare';
import { RUNNER_CAPABILITIES, chooseRunnerId, createRunners, pickRunner } from './index';
import { obscuraRunner } from './obscura';

interface Call {
  file: string;
  args: string[];
  env?: Record<string, string>;
}

let calls: Call[];
let requests: { url: string; headers: Record<string, string>; body: unknown }[];
let slept: number[];
beforeEach(() => {
  calls = [];
  requests = [];
  slept = [];
});

type Canned = string | Error | ExecResult;

const fakeExec = (responses: Canned[]): Exec => async (file, args, options) => {
  calls.push({ file, args, env: options.env });
  const next = responses.shift();
  if (next instanceof Error) throw next;
  if (typeof next === 'object') return next;
  return { stdout: next ?? '', stderr: '', exitCode: 0 };
};

const json = (value: unknown) => JSON.stringify(value);
const OPEN_OK = json({ success: true, data: { url: 'https://www2.hm.com/final', title: 'Jeans' } });
const EVAL_OK = json({ success: true, data: { result: '<html>page</html>' } });
const CLOSE_OK = json({ success: true, data: { closed: true } });

const res = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const fakeFetch = (responses: Response[]): typeof fetch =>
  (async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({
      url: String(input),
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return responses.shift() ?? res(500, {});
  }) as typeof fetch;

const sleep = async (ms: number) => void slept.push(ms);
const OPTIONS = { timeoutMs: 1000 };
const URL_1 = 'https://www2.hm.com/sv_se/herr/produkter/jeans.html';

describe('no stealth, anywhere', () => {
  it('never passes a stealth, proxy or user-agent option in any runner', async () => {
    await agentBrowserRunner({ exec: fakeExec([OPEN_OK, EVAL_OK, CLOSE_OK]), bin: 'agent-browser' }).fetchHtml!(URL_1, OPTIONS);
    await obscuraRunner({ exec: fakeExec(['<html></html>']), bin: 'obscura' }).fetchHtml!(URL_1, OPTIONS);
    await browserUseRunner({ exec: fakeExec([json({ ok: true, data: [] })]), uvBin: 'uv', scriptPath: 'x.py', env: { OPENAI_API_KEY: 'k' } })
      .extractStructured!(URL_1, {}, 'list products', OPTIONS);
    const cloudflare = cloudflareRunner({ fetch: fakeFetch([res(200, { success: true, result: '<html></html>' }), res(200, { success: true, result: [] })]), accountId: 'acc', apiToken: 'tok', sleep });
    await cloudflare.fetchHtml!(URL_1, OPTIONS);
    await cloudflare.extractStructured!(URL_1, {}, 'list products', OPTIONS);

    const everything = JSON.stringify([calls.map((call) => call.args), requests.map((request) => request.body)]);
    expect(everything).not.toMatch(/stealth/i);
    expect(everything).not.toMatch(/proxy/i);
    expect(everything).not.toMatch(/user-agent/i);
  });
});

describe('agent-browser', () => {
  it('opens, reads the rendered page and closes, in one session', async () => {
    const runner = agentBrowserRunner({ exec: fakeExec([OPEN_OK, EVAL_OK, CLOSE_OK]), bin: '/bin/ab', chromePath: '/Applications/Chrome' });
    const page = await runner.fetchHtml!(URL_1, OPTIONS);
    expect(page).toMatchObject({ url: URL_1, finalUrl: 'https://www2.hm.com/final', status: null, html: '<html>page</html>', runner: 'agent-browser' });

    const sessions = calls.map((call) => call.args[call.args.indexOf('--session') + 1]);
    expect(new Set(sessions).size).toBe(1);
    expect(sessions[0]).toMatch(/^stilindex-[a-z0-9]+$/);
    expect(calls.map((call) => call.args.at(-2) === 'open' ? 'open' : call.args.at(-1) === 'close' ? 'close' : 'eval')).toEqual(['open', 'eval', 'close']);
    expect(calls[0]!.args.at(-1)).toBe(URL_1);
    expect(calls.every((call) => call.file === '/bin/ab' && call.env?.AGENT_BROWSER_EXECUTABLE_PATH === '/Applications/Chrome')).toBe(true);
  });

  it('closes its session and reports the browser’s own message when a step fails', async () => {
    const failed = { stdout: json({ success: false, error: 'Navigation failed: net::ERR_NAME_NOT_RESOLVED' }), stderr: '', exitCode: 1 };
    const runner = agentBrowserRunner({ exec: fakeExec([failed, CLOSE_OK]), bin: 'agent-browser' });
    await expect(runner.fetchHtml!(URL_1, OPTIONS)).rejects.toMatchObject({ code: 'exit', message: expect.stringContaining('ERR_NAME_NOT_RESOLVED') });
    expect(calls.at(-1)!.args.at(-1)).toBe('close');
  });

  it('still returns the page when closing fails', async () => {
    const runner = agentBrowserRunner({ exec: fakeExec([OPEN_OK, EVAL_OK, new RunnerError('timeout', 'slow')]), bin: 'agent-browser' });
    expect((await runner.fetchHtml!(URL_1, OPTIONS)).html).toBe('<html>page</html>');
  });

  it('rejects output it does not understand', async () => {
    const runner = agentBrowserRunner({ exec: fakeExec([OPEN_OK, 'not json', CLOSE_OK]), bin: 'agent-browser' });
    await expect(runner.fetchHtml!(URL_1, OPTIONS)).rejects.toMatchObject({ code: 'bad-output' });
  });

  it('detects its version, or says how to install it', async () => {
    expect(await agentBrowserRunner({ exec: fakeExec(['agent-browser 0.45.0\n']), bin: 'agent-browser' }).detect())
      .toEqual({ id: 'agent-browser', available: true, reason: '', version: '0.45.0' });
    expect(await agentBrowserRunner({ exec: fakeExec([new RunnerError('missing', 'x')]), bin: 'agent-browser' }).detect())
      .toMatchObject({ available: false, reason: expect.stringContaining('pnpm add agent-browser') });
  });
});

describe('obscura', () => {
  it('passes the URL as one argument, never through a shell', async () => {
    const url = 'https://www2.hm.com/x?a=1&b=$(rm -rf ~)';
    const page = await obscuraRunner({ exec: fakeExec(['<html>o</html>']), bin: 'obscura' }).fetchHtml!(url, OPTIONS);
    expect(calls.at(-1)).toMatchObject({ file: 'obscura', args: ['fetch', url, '--dump', 'html'] });
    expect(page).toMatchObject({ html: '<html>o</html>', status: null, finalUrl: url, runner: 'obscura' });
  });

  it('fails on a non-zero exit with the end of its error output', async () => {
    const runner = obscuraRunner({ exec: fakeExec([{ stdout: '', stderr: 'error: connection reset by peer', exitCode: 2 }]), bin: 'obscura' });
    await expect(runner.fetchHtml!(URL_1, OPTIONS)).rejects.toMatchObject({ code: 'exit', message: expect.stringContaining('connection reset') });
  });

  it('is unavailable when the binary is missing, without throwing', async () => {
    expect(await obscuraRunner({ exec: fakeExec([new RunnerError('missing', 'x')]), bin: 'obscura' }).detect())
      .toMatchObject({ id: 'obscura', available: false, reason: expect.stringContaining('Not on PATH') });
  });
});

describe('cloudflare', () => {
  it('needs both credentials', async () => {
    expect((await cloudflareRunner({ fetch: fakeFetch([]), sleep }).detect()).available).toBe(false);
    expect((await cloudflareRunner({ fetch: fakeFetch([]), accountId: 'acc', sleep }).detect()).available).toBe(false);
    expect((await cloudflareRunner({ fetch: fakeFetch([]), accountId: 'acc', apiToken: 'tok', sleep }).detect()).available).toBe(true);
    expect(requests).toEqual([]);
  });

  it('sends the bearer token and waits once on 429', async () => {
    const runner = cloudflareRunner({
      fetch: fakeFetch([res(429, {}, { 'retry-after': '2' }), res(200, { success: true, result: '<html>ok</html>' })]),
      accountId: 'acc', apiToken: 'tok', sleep,
    });
    expect((await runner.fetchHtml!(URL_1, OPTIONS)).html).toBe('<html>ok</html>');
    expect(slept).toEqual([2000]);
    expect(requests[0]).toMatchObject({
      url: 'https://api.cloudflare.com/client/v4/accounts/acc/browser-run/content',
      headers: { authorization: 'Bearer tok' },
      body: { url: URL_1 },
    });
  });

  it('caps the wait, gives up after a second 429 and never echoes the token', async () => {
    const runner = cloudflareRunner({ fetch: fakeFetch([res(429, {}, { 'retry-after': '9999' }), res(429, {})]), accountId: 'acc', apiToken: 'tok-secret', sleep });
    const error = await runner.fetchHtml!(URL_1, OPTIONS).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: 'http' });
    expect(slept).toEqual([30_000]);
    expect(String((error as Error).message)).not.toContain('tok-secret');
  });

  it('asks for structured data with the schema', async () => {
    const schema = { type: 'array' };
    const runner = cloudflareRunner({ fetch: fakeFetch([res(200, { success: true, result: [{ title: 'Jeans' }] })]), accountId: 'acc', apiToken: 'tok', sleep });
    expect(await runner.extractStructured!(URL_1, schema, 'list products', OPTIONS)).toEqual([{ title: 'Jeans' }]);
    expect(requests[0]).toMatchObject({
      url: 'https://api.cloudflare.com/client/v4/accounts/acc/browser-run/json',
      body: { url: URL_1, prompt: 'list products', response_format: { type: 'json_schema', json_schema: schema } },
    });
  });

  it('fails when the API says it did not succeed', async () => {
    const runner = cloudflareRunner({ fetch: fakeFetch([res(200, { success: false, errors: [{ message: 'nope' }] })]), accountId: 'acc', apiToken: 'tok', sleep });
    await expect(runner.fetchHtml!(URL_1, OPTIONS)).rejects.toMatchObject({ code: 'http' });
  });
});

describe('browser-use', () => {
  const make = (responses: Canned[], env: Record<string, string | undefined>) =>
    browserUseRunner({ exec: fakeExec(responses), uvBin: 'uv', scriptPath: '/repo/workers/browser-use/extract.py', env });

  it('is unavailable without a model key, and never counts the hosted service’s key', async () => {
    expect((await make(['uv 0.10.9'], {}).detect()).available).toBe(false);
    expect((await make(['uv 0.10.9'], { BROWSER_USE_API_KEY: 'cloud' }).detect()).available).toBe(false);
    expect((await make([new RunnerError('missing', 'x')], { OPENAI_API_KEY: 'k' }).detect()).available).toBe(false);
    expect(await make(['uv 0.10.9 (f675560f3)'], { ANTHROPIC_API_KEY: 'k' }).detect()).toMatchObject({ available: true });
  });

  it('runs the script with the URL, schema and prompt as separate arguments', async () => {
    const data = await make([json({ ok: true, data: [{ title: 'Jeans' }] })], { OPENAI_API_KEY: 'k' })
      .extractStructured!(URL_1, { type: 'array' }, 'list products', OPTIONS);
    expect(data).toEqual([{ title: 'Jeans' }]);
    expect(calls[0]).toMatchObject({
      file: 'uv',
      args: ['run', '--script', '/repo/workers/browser-use/extract.py', '--url', URL_1, '--schema', '{"type":"array"}', '--prompt', 'list products'],
    });
    expect(calls[0]!.env).toEqual({ OPENAI_API_KEY: 'k' });
  });

  it('rejects output that is not what was asked for', async () => {
    await expect(make(['not json'], { OPENAI_API_KEY: 'k' }).extractStructured!(URL_1, {}, 'p', OPTIONS)).rejects.toMatchObject({ code: 'bad-output' });
    await expect(make([json({ ok: false, error: 'model refused' })], { OPENAI_API_KEY: 'k' }).extractStructured!(URL_1, {}, 'p', OPTIONS))
      .rejects.toMatchObject({ code: 'exit', message: expect.stringContaining('model refused') });
  });
});

describe('choosing a runner', () => {
  const all = createRunners({}, { exec: fakeExec([]), fetch: fakeFetch([]), sleep });
  const statuses = (available: Partial<Record<RunnerId, boolean>>): RunnerStatus[] =>
    all.map((runner) => ({ id: runner.id, available: available[runner.id] ?? false, reason: '', version: null }));

  it('creates all four runners', () => {
    expect(all.map((runner) => runner.id).sort()).toEqual(['agent-browser', 'browser-use', 'cloudflare', 'obscura']);
  });

  it('picks the first available preferred runner, then any available one, else none', () => {
    expect(pickRunner(['cloudflare', 'agent-browser'], statuses({ 'agent-browser': true }), all)?.id).toBe('agent-browser');
    expect(pickRunner(['agent-browser', 'cloudflare'], statuses({ 'agent-browser': true, cloudflare: true }), all)?.id).toBe('agent-browser');
    expect(pickRunner(['obscura'], statuses({ 'browser-use': true }), all)?.id).toBe('browser-use');
    expect(pickRunner(['obscura'], statuses({}), all)).toBeNull();
  });
});

describe('choosing a runner for what the job needs', () => {
  const statuses = (ids: RunnerId[]): RunnerStatus[] =>
    (['agent-browser', 'obscura', 'cloudflare', 'browser-use'] as const).map((id) => ({ id, available: ids.includes(id), reason: '', version: null }));

  it('skips a structured-only backend when the job needs page HTML', () => {
    const preferred: RunnerId[] = ['cloudflare', 'browser-use', 'agent-browser'];
    expect(chooseRunnerId(preferred, statuses(['browser-use', 'agent-browser']), { needsHtml: true })).toBe('agent-browser');
    expect(chooseRunnerId(preferred, statuses(['browser-use', 'agent-browser']), { needsHtml: false })).toBe('browser-use');
    expect(chooseRunnerId(preferred, statuses(['browser-use']), { needsHtml: true })).toBeNull();
  });

  it('knows each backend’s abilities without instantiating it', () => {
    expect(RUNNER_CAPABILITIES['browser-use']).toEqual({ html: false, structured: true });
    expect(RUNNER_CAPABILITIES.cloudflare).toEqual({ html: true, structured: true });
  });

  it('applies the same rule when picking a runner object', () => {
    const all = createRunners({}, { exec: fakeExec([]), fetch: fakeFetch([]), sleep });
    expect(pickRunner(['browser-use', 'agent-browser'], statuses(['browser-use', 'agent-browser']), all, { needsHtml: true })?.id).toBe('agent-browser');
  });
});
