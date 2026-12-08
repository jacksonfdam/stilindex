import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Exec } from '@stilindex/parsers';
import { describe, expect, it } from 'vitest';
import type { Qualification } from './hardware';
import { decideInstall, installIsComplete, readInstalled, runInstall, type InstalledRecord, type InstallPlan } from './install';
import { filesFor, loadManifest, type ManifestFile } from './manifest';
import { localTryOnPaths } from './paths';

const GiB = 1024 ** 3;
const manifest = loadManifest();
const mac36: Qualification = { ok: true, platform: 'darwin-arm64', size: 'q8', untested: false };
const totalBytes = filesFor(manifest, 'darwin-arm64', 'q8').reduce((sum, file) => sum + file.bytes, 0);

const record = (manifestVersion: number): InstalledRecord => ({
  manifestVersion,
  platform: 'darwin-arm64',
  size: 'q8',
  files: [],
  installedAt: '2026-12-01T00:00:00.000Z',
});

const decide = (overrides: Partial<Parameters<typeof decideInstall>[0]> = {}) =>
  decideInstall({
    qualification: mac36,
    installed: null,
    declined: false,
    answer: undefined,
    interactive: true,
    freeBytes: 100 * GiB,
    manifest,
    ...overrides,
  });

describe('decideInstall', () => {
  it('skips a machine that does not qualify, with the reason', () => {
    expect(decide({ qualification: { ok: false, reason: 'Local try-on needs a Mac with Apple Silicon.' } })).toEqual({
      action: 'skip',
      message: 'Local try-on needs a Mac with Apple Silicon.',
    });
  });

  it('asks on a qualifying machine with nothing installed', () => {
    const decision = decide();
    expect(decision.action).toBe('ask');
    if (decision.action !== 'skip') {
      expect(decision.plan.bytes).toBe(totalBytes);
      expect(decision.plan.update).toBe(false);
      expect(decision.plan.files.map((file) => file.id)).toEqual(['sd-cli-darwin-arm64', 'diffusion-q8', 'text-encoder', 'vae']);
    }
  });

  it('does not ask again after a no, and says how to install later', () => {
    const decision = decide({ declined: true });
    expect(decision.action).toBe('skip');
    if (decision.action === 'skip') expect(decision.message).toContain('STILINDEX_LOCAL_TRYON=1');
  });

  it('installs on STILINDEX_LOCAL_TRYON=1 even after a no', () => {
    expect(decide({ declined: true, answer: '1' }).action).toBe('install');
  });

  it('skips on STILINDEX_LOCAL_TRYON=0', () => {
    expect(decide({ answer: '0' }).action).toBe('skip');
  });

  it('says nothing when there is no terminal to ask in', () => {
    expect(decide({ interactive: false })).toEqual({ action: 'skip', message: '' });
  });

  it('says nothing when the current version is installed', () => {
    expect(decide({ installed: record(manifest.version) })).toEqual({ action: 'skip', message: '' });
  });

  it('offers an update to an older install even after a no to the first offer', () => {
    const decision = decide({ installed: record(manifest.version - 1), declined: true });
    expect(decision.action).toBe('ask');
    if (decision.action !== 'skip') expect(decision.plan.update).toBe(true);
  });

  it('marks untested machines', () => {
    const decision = decide({ qualification: { ok: true, platform: 'darwin-arm64', size: 'q4', untested: true } });
    expect(decision.action !== 'skip' && decision.untested).toBe(true);
  });

  it('counts what is already downloaded, so an interrupted install can resume on a tight disk', () => {
    const onDisk = (file: ManifestFile) => (file.id === 'diffusion-q8' ? file.bytes - 1000 : 0);
    const remaining = totalBytes - (filesFor(manifest, 'darwin-arm64', 'q8')[1]!.bytes - 1000);
    expect(decide({ answer: '1', freeBytes: remaining + GiB + 1, bytesOnDisk: onDisk }).action).toBe('install');
    expect(decide({ answer: '1', freeBytes: remaining + GiB + 1 }).action).toBe('skip');
  });

  it('refuses when the disk is too full, naming both sizes', () => {
    const decision = decide({ answer: '1', freeBytes: 2e9 });
    expect(decision.action).toBe('skip');
    if (decision.action === 'skip') {
      expect(decision.message).toContain('2.0 GB free');
      expect(decision.message).toContain(`${((totalBytes + GiB) / 1e9).toFixed(1)} GB`);
    }
  });
});

describe('readInstalled', () => {
  it('gives null for a missing or broken file', () => {
    const paths = localTryOnPaths(mkdtempSync(join(tmpdir(), 'stilindex-install-')));
    expect(readInstalled(paths)).toBeNull();
    mkdirSync(paths.root, { recursive: true });
    writeFileSync(paths.installed, '{ not json');
    expect(readInstalled(paths)).toBeNull();
  });
});

/** A plan of tiny stand-in files, with fakes that record the order of what happened. */
function fixture() {
  const paths = localTryOnPaths(mkdtempSync(join(tmpdir(), 'stilindex-install-')));
  const file = (id: string, path: string): ManifestFile => ({ id, url: `https://example.test/${id}`, bytes: 1, sha256: 'a'.repeat(64), path });
  const plan: InstallPlan = {
    manifestVersion: manifest.version,
    platform: 'darwin-arm64',
    size: 'q8',
    binaryInArchive: 'sd-cli',
    update: false,
    bytes: 4,
    files: [file('sd-cli-darwin-arm64', 'downloads/sd.zip'), file('diffusion-q8', 'models/d.gguf'), file('text-encoder', 'models/t.gguf'), file('vae', 'models/v.safetensors')],
  };
  const calls: string[] = [];
  const deps = {
    paths,
    now: () => new Date('2026-12-08T10:00:00.000Z'),
    download: async (manifestFile: ManifestFile, root: string) => {
      calls.push(`download ${manifestFile.id}`);
      mkdirSync(dirname(join(root, manifestFile.path)), { recursive: true });
      writeFileSync(join(root, manifestFile.path), 'x');
    },
    unzip: async (_archive: string, dest: string) => {
      calls.push('unzip');
      mkdirSync(dest, { recursive: true });
      writeFileSync(join(dest, 'sd-cli'), '#!/bin/sh\n');
    },
    exec: (async (file, args) => {
      calls.push(`exec ${args.join(' ')}`);
      calls.push(`installed.json exists: ${existsSync(paths.installed)}`);
      return { stdout: 'stable-diffusion.cpp version unknown, commit 682da3a\n', stderr: '', exitCode: 0 };
    }) as Exec,
  };
  return { paths, plan, calls, deps };
}

describe('runInstall', () => {
  it('checks the program runs before downloading the models, then writes installed.json last', async () => {
    const { paths, plan, calls, deps } = fixture();
    const result = await runInstall(plan, deps);
    expect(calls).toEqual([
      'download sd-cli-darwin-arm64',
      'unzip',
      'exec --version',
      'installed.json exists: false',
      'download diffusion-q8',
      'download text-encoder',
      'download vae',
    ]);
    expect(readInstalled(paths)).toEqual(result);
    expect(result.files.map((entry) => entry.id)).toEqual(['sd-cli-darwin-arm64', 'diffusion-q8', 'text-encoder', 'vae']);
    expect(result.manifestVersion).toBe(manifest.version);
  });

  it('leaves an older installed.json alone when a download fails', async () => {
    const { paths, plan, deps } = fixture();
    mkdirSync(paths.root, { recursive: true });
    writeFileSync(paths.installed, JSON.stringify(record(0)));
    deps.download = async () => {
      throw new Error('connection reset');
    };
    await expect(runInstall({ ...plan, update: true }, deps)).rejects.toThrow('connection reset');
    expect(JSON.parse(readFileSync(paths.installed, 'utf8')).manifestVersion).toBe(0);
  });

  it('downloads no model and writes nothing when the program does not run', async () => {
    const { paths, plan, calls, deps } = fixture();
    deps.exec = (async () => ({ stdout: '', stderr: 'dyld: Library not loaded', exitCode: 1 })) as Exec;
    await expect(runInstall(plan, deps)).rejects.toThrow(/sd-cli/);
    expect(existsSync(paths.installed)).toBe(false);
    expect(calls.filter((call) => call.startsWith('download'))).toEqual(['download sd-cli-darwin-arm64']);
  });

  it('removes files an older install had that the new one does not list', async () => {
    const { paths, plan, deps } = fixture();
    mkdirSync(paths.models, { recursive: true });
    writeFileSync(join(paths.models, 'old.gguf'), 'old');
    mkdirSync(paths.root, { recursive: true });
    writeFileSync(
      paths.installed,
      JSON.stringify({ ...record(0), files: [{ id: 'diffusion-q8', path: 'models/old.gguf', bytes: 3, sha256: 'b'.repeat(64) }] }),
    );
    await runInstall({ ...plan, update: true }, deps);
    expect(existsSync(join(paths.models, 'old.gguf'))).toBe(false);
    expect(existsSync(join(paths.models, 'd.gguf'))).toBe(true);
  });

  it('forgets an earlier no once installed', async () => {
    const { paths, plan, deps } = fixture();
    mkdirSync(paths.root, { recursive: true });
    writeFileSync(paths.declined, '');
    await runInstall(plan, deps);
    expect(existsSync(paths.declined)).toBe(false);
  });
});

describe('installIsComplete', () => {
  it('is true right after an install and false once a file shrinks or the program is gone', async () => {
    const { paths, plan, deps } = fixture();
    const result = await runInstall(plan, deps);
    expect(installIsComplete(result, paths)).toBe(true);
    writeFileSync(join(paths.root, 'models/d.gguf'), '');
    expect(installIsComplete(result, paths)).toBe(false);
  });

  it('is false when sd-cli is missing', async () => {
    const { paths, plan, deps } = fixture();
    const result = await runInstall(plan, deps);
    writeFileSync(join(paths.root, 'models/d.gguf'), 'x');
    rmSync(paths.sdCli);
    expect(installIsComplete(result, paths)).toBe(false);
  });
});
