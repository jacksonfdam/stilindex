import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DownloadError, downloadVerified } from './download';
import type { ManifestFile } from './manifest';

const BODY = randomBytes(256 * 1024);
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

interface Behaviour {
  body: Buffer;
  ignoreRange?: boolean;
}

let server: Server;
let base: string;
let requests: IncomingHttpHeaders[];
let behaviour: Behaviour;
let root: string;

beforeEach(async () => {
  requests = [];
  behaviour = { body: BODY };
  root = mkdtempSync(join(tmpdir(), 'stilindex-download-'));
  server = createServer((request, response) => {
    requests.push(request.headers);
    const range = /^bytes=(\d+)-$/.exec(request.headers.range ?? '');
    if (range && !behaviour.ignoreRange) {
      const start = Number(range[1]);
      response.writeHead(206, { 'content-length': behaviour.body.length - start });
      response.end(behaviour.body.subarray(start));
      return;
    }
    response.writeHead(200, { 'content-length': behaviour.body.length });
    response.end(behaviour.body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const file = (overrides: Partial<ManifestFile> = {}): ManifestFile => ({
  id: 'model',
  url: `${base}/model.gguf`,
  bytes: BODY.length,
  sha256: sha(BODY),
  path: 'models/model.gguf',
  ...overrides,
});

const finalPath = () => join(root, 'models/model.gguf');
const partPath = () => `${finalPath()}.part`;

describe('downloadVerified', () => {
  it('downloads and verifies a file', async () => {
    await downloadVerified(file(), root);
    expect(readFileSync(finalPath())).toEqual(BODY);
    expect(existsSync(partPath())).toBe(false);
  });

  it('resumes a partial file', async () => {
    mkdirSync(dirname(partPath()), { recursive: true });
    const half = BODY.length / 2;
    writeFileSync(partPath(), BODY.subarray(0, half));
    await downloadVerified(file(), root);
    expect(requests[0]?.range).toBe(`bytes=${half}-`);
    expect(readFileSync(finalPath())).toEqual(BODY);
  });

  it('starts over when the server ignores the range', async () => {
    behaviour.ignoreRange = true;
    mkdirSync(dirname(partPath()), { recursive: true });
    writeFileSync(partPath(), BODY.subarray(0, 1000));
    await downloadVerified(file(), root);
    expect(readFileSync(finalPath())).toEqual(BODY);
  });

  it('deletes a file with the wrong checksum', async () => {
    const error = await downloadVerified(file({ sha256: 'a'.repeat(64) }), root).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DownloadError);
    expect((error as DownloadError).code).toBe('checksum');
    expect(existsSync(partPath())).toBe(false);
    expect(existsSync(finalPath())).toBe(false);
  });

  it('refuses a larger body than the manifest says', async () => {
    const error = await downloadVerified(file({ bytes: 1000 }), root).catch((caught: unknown) => caught);
    expect((error as DownloadError).code).toBe('size');
    expect(existsSync(finalPath())).toBe(false);
  });

  it('skips a file that is already there and verified', async () => {
    mkdirSync(dirname(finalPath()), { recursive: true });
    writeFileSync(finalPath(), BODY);
    await downloadVerified(file(), root);
    expect(requests).toHaveLength(0);
  });

  it('reports a server error as a network failure', async () => {
    const error = await downloadVerified(file({ url: `${base.replace(/:\d+$/, ':1')}/model.gguf` }), root).catch((caught: unknown) => caught);
    expect((error as DownloadError).code).toBe('network');
  });

  it('reports progress up to the full size', async () => {
    const seen: number[] = [];
    await downloadVerified(file(), root, { onProgress: (done) => seen.push(done) });
    expect(seen.at(-1)).toBe(BODY.length);
  });
});
