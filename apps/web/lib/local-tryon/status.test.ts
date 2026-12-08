import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Exec } from '@stilindex/parsers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MachineFacts } from './hardware';
import type { InstalledRecord } from './install';
import { filesFor, loadManifest } from './manifest';
import { localTryOnPaths, type LocalTryOnPaths } from './paths';
import { localTryOnStatus, resetStatusCache } from './status';

const GiB = 1024 ** 3;
const manifest = loadManifest();
const mac = (memoryGiB: number): MachineFacts => ({ platform: 'darwin', arch: 'arm64', memoryBytes: memoryGiB * GiB, macOSVersion: '26.1', gpuMemoryBytes: null });

const VERSION_OK: Exec = async () => ({ stdout: 'stable-diffusion.cpp version unknown, commit 682da3a\n', stderr: '', exitCode: 0 });

let paths: LocalTryOnPaths;

beforeEach(() => {
  resetStatusCache();
  paths = localTryOnPaths(mkdtempSync(join(tmpdir(), 'stilindex-status-')));
});

/** Writes an install of tiny files and the record that lists them. */
function install(manifestVersion = manifest.version): InstalledRecord {
  const files = [
    { id: 'sd-cli-darwin-arm64', path: 'downloads/sd.zip' },
    { id: 'diffusion-q8', path: 'models/d.gguf' },
    { id: 'text-encoder', path: 'models/t.gguf' },
    { id: 'vae', path: 'models/v.safetensors' },
  ].map((file) => ({ ...file, bytes: 3, sha256: 'a'.repeat(64) }));
  for (const file of files) {
    mkdirSync(dirname(join(paths.root, file.path)), { recursive: true });
    writeFileSync(join(paths.root, file.path), 'abc');
  }
  mkdirSync(paths.bin, { recursive: true });
  writeFileSync(paths.sdCli, '#!/bin/sh\n');
  const record: InstalledRecord = { manifestVersion, platform: 'darwin-arm64', size: 'q8', files, installedAt: '2026-12-08T10:00:00.000Z' };
  writeFileSync(paths.installed, JSON.stringify(record));
  return record;
}

const status = (facts: MachineFacts = mac(36), exec: Exec = VERSION_OK) => localTryOnStatus({ exec, paths, manifest, facts: async () => facts });

describe('localTryOnStatus', () => {
  it('reports a machine that cannot run it, with the reason', async () => {
    expect(await status(mac(8))).toEqual({ usable: false, code: 'unsupported', message: expect.stringContaining('16 GB') });
  });

  it('reports a missing install with the command and the download size', async () => {
    const result = await status();
    const bytes = filesFor(manifest, 'darwin-arm64', 'q8').reduce((sum, file) => sum + file.bytes, 0);
    expect(result).toMatchObject({ usable: false, code: 'not-installed' });
    if (!result.usable) {
      expect(result.message).toContain('STILINDEX_LOCAL_TRYON=1 ./run.sh');
      expect(result.message).toContain(`${(bytes / 1e9).toFixed(1)} GB`);
    }
  });

  it('reports an install from an older manifest as outdated', async () => {
    install(0);
    expect(await status()).toEqual({ usable: false, code: 'outdated', message: 'Run ./run.sh to update local try-on.' });
  });

  it('reports a missing file as broken', async () => {
    const record = install();
    writeFileSync(join(paths.root, record.files[1]!.path), 'a');
    const result = await status();
    expect(result).toMatchObject({ usable: false, code: 'broken' });
    if (!result.usable) expect(result.message).toContain('STILINDEX_LOCAL_TRYON=1 ./run.sh');
  });

  it('reports a program that will not start as broken', async () => {
    install();
    expect(await status(mac(36), async () => ({ stdout: '', stderr: 'dyld: Library not loaded', exitCode: 1 }))).toMatchObject({ usable: false, code: 'broken' });
  });

  it('reports a working install as usable, with the version', async () => {
    install();
    expect(await status()).toEqual({ usable: true, untested: false, version: 'stable-diffusion.cpp version unknown, commit 682da3a' });
  });

  it('carries the untested mark of a 16 GB Mac', async () => {
    install();
    expect(await status(mac(16))).toMatchObject({ usable: true, untested: true });
  });

  it('remembers the answer until reset', async () => {
    let calls = 0;
    const counting: Exec = async (...args) => {
      calls += 1;
      return VERSION_OK(...args);
    };
    install();
    await status(mac(36), counting);
    await status(mac(36), counting);
    expect(calls).toBe(1);
    resetStatusCache();
    await status(mac(36), counting);
    expect(calls).toBe(2);
  });
});
