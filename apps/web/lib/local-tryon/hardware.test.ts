import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { largestDeviceLocalHeap, qualify, readMachineFacts, type MachineFacts } from './hardware';
import { loadManifest } from './manifest';

const GiB = 1024 ** 3;
const manifest = loadManifest();

const mac = (memoryGiB: number, overrides: Partial<MachineFacts> = {}): MachineFacts => ({
  platform: 'darwin',
  arch: 'arm64',
  memoryBytes: memoryGiB * GiB,
  macOSVersion: '26.1',
  gpuMemoryBytes: null,
  ...overrides,
});

const linux = (gpuMemoryBytes: number | null): MachineFacts => ({
  platform: 'linux',
  arch: 'x64',
  memoryBytes: 32 * GiB,
  macOSVersion: null,
  gpuMemoryBytes,
});

describe('qualify', () => {
  it('gives a 36 GB Apple Silicon Mac the large model', () => {
    expect(qualify(mac(36), manifest)).toEqual({ ok: true, platform: 'darwin-arm64', size: 'q8', untested: false });
  });

  it('gives a 24 GB Mac the large model', () => {
    expect(qualify(mac(24), manifest)).toEqual({ ok: true, platform: 'darwin-arm64', size: 'q8', untested: false });
  });

  it('gives a 16 GB Mac the small model and marks it untested', () => {
    expect(qualify(mac(16), manifest)).toEqual({ ok: true, platform: 'darwin-arm64', size: 'q4', untested: true });
  });

  it('counts a Mac reporting a little under 16 GiB as 16 GB', () => {
    expect(qualify(mac(15.9), manifest)).toMatchObject({ ok: true, size: 'q4' });
  });

  it('refuses a Mac with 8 GB', () => {
    const result = qualify(mac(8), manifest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('16 GB');
  });

  it('refuses an Intel Mac', () => {
    const result = qualify(mac(32, { arch: 'x64' }), manifest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('Apple Silicon');
  });

  it('refuses a macOS older than the pinned build supports', () => {
    const result = qualify(mac(36, { macOSVersion: '15.7.1' }), manifest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('macOS 26.0 or later');
  });

  it('refuses a Mac whose version could not be read', () => {
    expect(qualify(mac(36, { macOSVersion: null }), manifest).ok).toBe(false);
  });

  it('offers Linux with an 8 GB Vulkan GPU, marked untested', () => {
    expect(qualify(linux(8 * GiB), manifest)).toEqual({ ok: true, platform: 'linux-x64-vulkan', size: 'q8', untested: true });
  });

  it('refuses Linux with a 4 GB GPU', () => {
    expect(qualify(linux(4 * GiB), manifest).ok).toBe(false);
  });

  it('refuses Linux without a Vulkan GPU and says so', () => {
    const result = qualify(linux(null), manifest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('Vulkan');
  });

  it('points Windows at WSL', () => {
    const result = qualify({ ...linux(8 * GiB), platform: 'win32' }, manifest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('WSL');
  });
});

describe('largestDeviceLocalHeap', () => {
  it('reads the largest device-local heap from vulkaninfo', () => {
    const text = readFileSync(join(import.meta.dirname, 'fixtures/vulkaninfo.txt'), 'utf8');
    expect(largestDeviceLocalHeap(text)).toBe(8 * GiB);
  });

  it('ignores software (CPU) devices and integrated GPUs, whose memory is the system RAM', () => {
    const text = readFileSync(join(import.meta.dirname, 'fixtures/vulkaninfo-cpu-only.txt'), 'utf8');
    expect(largestDeviceLocalHeap(text)).toBeNull();
  });

  it('gives null for empty output', () => {
    expect(largestDeviceLocalHeap('')).toBeNull();
  });
});

describe('readMachineFacts', () => {
  it('treats a missing vulkaninfo as no GPU rather than failing', async () => {
    const facts = await readMachineFacts(
      async () => {
        throw new Error('vulkaninfo was not found.');
      },
      { platform: 'linux', arch: 'x64', totalmem: () => 32 * GiB },
    );
    expect(facts.gpuMemoryBytes).toBeNull();
  });

  it('reads the macOS version from sw_vers', async () => {
    const facts = await readMachineFacts(async (file) => ({ stdout: file === 'sw_vers' ? '26.1\n' : '', stderr: '', exitCode: 0 }), {
      platform: 'darwin',
      arch: 'arm64',
      totalmem: () => 36 * GiB,
    });
    expect(facts).toEqual({ platform: 'darwin', arch: 'arm64', memoryBytes: 36 * GiB, macOSVersion: '26.1', gpuMemoryBytes: null });
  });
});
