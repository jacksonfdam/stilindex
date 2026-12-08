import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BrowserRunner, PageResult } from '@stilindex/parsers';
import type { Log, LogFields, LogLevel } from './log';
import { savePagesTo } from './save-pages';

let dir: string;
let logged: { level: LogLevel; message: string; fields?: LogFields }[];
const log: Log = (level, message, fields) => void logged.push({ level, message, fields });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'stilindex pages '));
  logged = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const page = (overrides: Partial<PageResult> = {}): PageResult => ({
  url: 'https://www.example.se/herr/byxor/?p=2',
  finalUrl: 'https://www.example.se/herr/byxor/?p=2',
  status: 200,
  html: '<html><body>listing</body></html>',
  runner: 'cloudflare',
  fetchedAt: '2026-12-08T10:15:30.123Z',
  ...overrides,
});

const htmlRunner = (result: PageResult): BrowserRunner => ({
  id: 'cloudflare',
  capabilities: { html: true, structured: true },
  detect: async () => ({ id: 'cloudflare', available: true, version: null, reason: '' }),
  fetchHtml: async () => result,
  extractStructured: async () => ({ products: [] }),
});

it('saves each page it reads under the host it ended on, and hands the page on unchanged', async () => {
  const fetched = page();
  const runner = savePagesTo(htmlRunner(fetched), dir, log);

  const result = await runner.fetchHtml!(fetched.url, { timeoutMs: 1000 });

  expect(result).toBe(fetched);
  const files = readdirSync(join(dir, 'www.example.se')).filter((name) => name.endsWith('.html'));
  expect(files).toHaveLength(1);
  expect(files[0]).toContain('herr-byxor');
  expect(readFileSync(join(dir, 'www.example.se', files[0]!), 'utf8')).toBe(fetched.html);
});

it('records where each saved page came from in pages.jsonl', async () => {
  const fetched = page({ finalUrl: 'https://www.example.se/herr/byxor/?p=2&sort=new' });
  await savePagesTo(htmlRunner(fetched), dir, log).fetchHtml!(fetched.url, { timeoutMs: 1000 });

  const lines = readFileSync(join(dir, 'www.example.se', 'pages.jsonl'), 'utf8').trim().split('\n');
  expect(lines).toHaveLength(1);
  const entry = JSON.parse(lines[0]!);
  expect(entry).toMatchObject({
    url: fetched.url,
    finalUrl: fetched.finalUrl,
    status: 200,
    runner: 'cloudflare',
    fetchedAt: fetched.fetchedAt,
  });
  expect(readdirSync(join(dir, 'www.example.se'))).toContain(entry.file);
});

it('keeps every saved file inside the folder, whatever the address holds', async () => {
  const fetched = page({ finalUrl: 'https://www.example.se/%2e%2e/%2e%2e/etc/passwd?x=../../y' });
  await savePagesTo(htmlRunner(fetched), dir, log).fetchHtml!(fetched.url, { timeoutMs: 1000 });

  const hostDir = join(dir, 'www.example.se');
  const [file] = readdirSync(hostDir).filter((name) => name.endsWith('.html'));
  expect(file).toBeDefined();
  expect(file).not.toContain('/');
  expect(resolve(hostDir, file!).startsWith(`${hostDir}/`)).toBe(true);
});

it('logs a page it cannot save and still hands it to the crawl', async () => {
  const blocker = join(dir, 'not-a-folder');
  writeFileSync(blocker, 'a file where the folder should be');
  const fetched = page();

  const result = await savePagesTo(htmlRunner(fetched), blocker, log).fetchHtml!(fetched.url, { timeoutMs: 1000 });

  expect(result).toBe(fetched);
  expect(logged).toHaveLength(1);
  expect(logged[0]).toMatchObject({ level: 'warn', message: 'could not save a page' });
});

it('leaves the rest of the backend as it was', async () => {
  const inner = htmlRunner(page());
  const runner = savePagesTo(inner, dir, log);
  expect(runner.id).toBe('cloudflare');
  expect(runner.capabilities).toEqual(inner.capabilities);
  expect(await runner.detect()).toEqual(await inner.detect());
  expect(await runner.extractStructured!('https://www.example.se/', {}, 'p', { timeoutMs: 1000 })).toEqual({ products: [] });

  const structuredOnly: BrowserRunner = { id: 'browser-use', capabilities: { html: false, structured: true }, detect: inner.detect };
  expect(savePagesTo(structuredOnly, dir, log).fetchHtml).toBeUndefined();
});
