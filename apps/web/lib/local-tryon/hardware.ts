import { arch as osArch, platform as osPlatform, totalmem } from 'node:os';
import type { Exec } from '@stilindex/parsers';
import type { Manifest, ModelSize, PlatformId } from './manifest';

/** What the installer needs to know about this machine. */
export interface MachineFacts {
  platform: NodeJS.Platform;
  arch: string;
  memoryBytes: number;
  /** `sw_vers -productVersion` on macOS, otherwise null. */
  macOSVersion: string | null;
  /** The largest device-local Vulkan heap on Linux, or null when none was found. */
  gpuMemoryBytes: number | null;
}

export type Qualification =
  | { ok: true; platform: PlatformId; size: ModelSize; untested: boolean }
  | { ok: false; reason: string };

const GiB = 1024 ** 3;
const MIN_MAC_GB = 16;
const LARGE_MODEL_MAC_GB = 24;
const MIN_GPU_GB = 8;

/** Memory in whole GiB, so a "16 GB" machine that reports a little less still counts as 16. */
const wholeGiB = (bytes: number): number => Math.round(bytes / GiB);

/** Compares dotted version numbers part by part: -1, 0 or 1. */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

/** Whether this machine can run local try-on, and with which build and model. */
export function qualify(facts: MachineFacts, manifest: Manifest): Qualification {
  if (facts.platform === 'darwin') {
    if (facts.arch !== 'arm64') return { ok: false, reason: 'Local try-on needs a Mac with Apple Silicon.' };
    const minMacOS = manifest.sdCli['darwin-arm64'].minMacOS;
    if (minMacOS && (!facts.macOSVersion || compareVersions(facts.macOSVersion, minMacOS) < 0)) {
      return { ok: false, reason: `Local try-on needs macOS ${minMacOS} or later.` };
    }
    const memory = wholeGiB(facts.memoryBytes);
    if (memory < MIN_MAC_GB) return { ok: false, reason: `Local try-on needs at least ${MIN_MAC_GB} GB of memory; this Mac has ${memory} GB.` };
    return memory >= LARGE_MODEL_MAC_GB
      ? { ok: true, platform: 'darwin-arm64', size: 'q8', untested: false }
      : { ok: true, platform: 'darwin-arm64', size: 'q4', untested: true };
  }

  if (facts.platform === 'linux') {
    if (facts.arch !== 'x64') return { ok: false, reason: 'Local try-on on Linux needs an x86-64 machine.' };
    if (facts.gpuMemoryBytes === null) {
      return { ok: false, reason: 'Local try-on on Linux needs a separate graphics card with a working Vulkan driver (vulkaninfo found none).' };
    }
    const memory = wholeGiB(facts.gpuMemoryBytes);
    if (memory < MIN_GPU_GB) return { ok: false, reason: `Local try-on needs a GPU with at least ${MIN_GPU_GB} GB; this one has ${memory} GB.` };
    return { ok: true, platform: 'linux-x64-vulkan', size: 'q8', untested: true };
  }

  if (facts.platform === 'win32') return { ok: false, reason: 'On Windows, run STILINDEX in WSL to use local try-on.' };
  return { ok: false, reason: 'Local try-on is not available on this operating system.' };
}

/**
 * The size of the largest device-local memory heap of a discrete GPU in
 * `vulkaninfo` output, or null when it lists none. Software (CPU) devices and
 * integrated GPUs are skipped: their "device-local" memory is the system RAM.
 */
export function largestDeviceLocalHeap(vulkaninfoText: string): number | null {
  let largest: number | null = null;
  let discrete = false;
  let heapSize: number | null = null;
  for (const line of vulkaninfoText.split('\n')) {
    const deviceType = /deviceType\s*=\s*(\S+)/.exec(line);
    if (deviceType) discrete = deviceType[1] === 'PHYSICAL_DEVICE_TYPE_DISCRETE_GPU';
    if (/memoryHeaps\[\d+\]/.test(line)) heapSize = null;
    const size = /^\s*size\s*=\s*(\d+)/.exec(line);
    if (size) heapSize = Number(size[1]);
    if (discrete && line.includes('MEMORY_HEAP_DEVICE_LOCAL_BIT') && heapSize !== null) {
      largest = Math.max(largest ?? 0, heapSize);
    }
  }
  return largest;
}

interface System {
  platform: NodeJS.Platform;
  arch: string;
  totalmem: () => number;
}

const thisSystem: System = { platform: osPlatform(), arch: osArch(), totalmem };

/** Reads the facts. A program that is missing or fails gives null for its fact, never an error. */
export async function readMachineFacts(exec: Exec, system: System = thisSystem): Promise<MachineFacts> {
  const output = async (file: string, args: string[]): Promise<string | null> => {
    try {
      const { stdout, exitCode } = await exec(file, args, { timeoutMs: 15_000, maxBytes: 4_000_000 });
      return exitCode === 0 ? stdout : null;
    } catch {
      return null;
    }
  };

  const macOSVersion = system.platform === 'darwin' ? ((await output('sw_vers', ['-productVersion']))?.trim() || null) : null;
  const vulkan = system.platform === 'linux' ? await output('vulkaninfo', []) : null;
  return {
    platform: system.platform,
    arch: system.arch,
    memoryBytes: system.totalmem(),
    macOSVersion,
    gpuMemoryBytes: vulkan === null ? null : largestDeviceLocalHeap(vulkan),
  };
}
