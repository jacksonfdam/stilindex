import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ManifestFile } from './manifest';

export class DownloadError extends Error {
  constructor(
    readonly code: 'network' | 'size' | 'checksum',
    message: string,
  ) {
    super(message);
    this.name = 'DownloadError';
  }
}

interface DownloadDeps {
  fetch?: typeof fetch;
  onProgress?: (done: number, total: number) => void;
}

const sizeOf = (path: string): number => (existsSync(path) ? statSync(path).size : 0);

async function sha256Of(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

async function writeChunks(body: ReadableStream<Uint8Array>, path: string, append: boolean, onChunk: (length: number) => void): Promise<void> {
  const out = createWriteStream(path, { flags: append ? 'a' : 'w' });
  const finished = new Promise<void>((resolve, reject) => {
    out.once('finish', resolve);
    out.once('error', reject);
  });
  try {
    for await (const chunk of body) {
      onChunk(chunk.length);
      if (!out.write(chunk)) await new Promise((resolve) => out.once('drain', resolve));
    }
  } finally {
    out.end();
  }
  await finished;
}

/**
 * Downloads one manifest file to `<root>/<file.path>` and proves it is the
 * pinned file: right size, right SHA-256. It is written to a `.part` file
 * first, which a later call resumes, and only renamed once it checks out.
 * A file already in place that checks out is left alone.
 */
export async function downloadVerified(file: ManifestFile, root: string, deps: DownloadDeps = {}): Promise<void> {
  const fetcher = deps.fetch ?? fetch;
  const target = join(root, file.path);
  const part = `${target}.part`;
  mkdirSync(dirname(target), { recursive: true });

  if (sizeOf(target) === file.bytes && (await sha256Of(target)) === file.sha256) return;
  rmSync(target, { force: true });

  let have = sizeOf(part);
  if (have > file.bytes) {
    rmSync(part, { force: true });
    have = 0;
  }

  if (have < file.bytes) {
    let response: Response;
    try {
      response = await fetcher(file.url, { headers: have > 0 ? { range: `bytes=${have}-` } : {}, redirect: 'follow' });
    } catch (error) {
      throw new DownloadError('network', `Could not download ${file.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (!response.ok || !response.body) throw new DownloadError('network', `Could not download ${file.id}: the server answered ${response.status}.`);

    // A server that ignores the range sends the whole file again: start over.
    const append = have > 0 && response.status === 206;
    let done = append ? have : 0;
    try {
      await writeChunks(response.body, part, append, (length) => {
        done += length;
        if (done > file.bytes) throw new DownloadError('size', `${file.id} is larger than expected.`);
        deps.onProgress?.(done, file.bytes);
      });
    } catch (error) {
      if (error instanceof DownloadError) {
        rmSync(part, { force: true });
        throw error;
      }
      // A dropped connection keeps the part file for the next attempt.
      throw new DownloadError('network', `The download of ${file.id} was interrupted. Run ./run.sh again to resume it.`);
    }
  }

  if (sizeOf(part) !== file.bytes) {
    throw new DownloadError('network', `The download of ${file.id} ended early. Run ./run.sh again to resume it.`);
  }
  if ((await sha256Of(part)) !== file.sha256) {
    rmSync(part, { force: true });
    throw new DownloadError('checksum', `${file.id} did not match its pinned checksum and was deleted.`);
  }
  renameSync(part, target);
}
