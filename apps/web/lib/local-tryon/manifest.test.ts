import { describe, expect, it } from 'vitest';
import { filesFor, loadManifest } from './manifest';
import { localTryOnPaths } from './paths';

const manifest = loadManifest();
const everyFile = [...Object.values(manifest.sdCli), ...Object.values(manifest.diffusion), manifest.textEncoder, manifest.vae];

describe('loadManifest', () => {
  it('loads the committed manifest', () => {
    expect(manifest.version).toBe(1);
  });

  it('pins every download to a fixed commit or release', () => {
    for (const file of everyFile) {
      expect(file.url.startsWith('https://')).toBe(true);
      expect(file.url).toMatch(/\/resolve\/[0-9a-f]{40}\/|\/releases\/download\/master-1204-682da3a\//);
      expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(file.bytes).toBeGreaterThan(0);
    }
  });

  it('uses the pinned checksums for the diffusion model', () => {
    expect(manifest.diffusion.q8).toMatchObject({
      bytes: 4_300_629_440,
      sha256: '0bba6951258ec8f92d51114a8fa13e66828297bfff58a738f52729b3ef66fa28',
    });
    expect(manifest.diffusion.q4).toMatchObject({
      bytes: 2_460_378_560,
      sha256: 'd1023499ef3f2f82ff7c50e6778495195c1b6cc34835741778868428111f9ff4',
    });
  });

  it('keeps every path inside the local try-on folder', () => {
    for (const file of everyFile) {
      expect(file.path).not.toContain('..');
      expect(file.path.startsWith('/')).toBe(false);
    }
  });

  it('records the oldest macOS the macOS build runs on', () => {
    expect(manifest.sdCli['darwin-arm64'].minMacOS).toBe('26.0');
  });
});

describe('filesFor', () => {
  it('selects the files for a 16 GB Mac', () => {
    expect(filesFor(manifest, 'darwin-arm64', 'q4').map((file) => file.id)).toEqual(['sd-cli-darwin-arm64', 'diffusion-q4', 'text-encoder', 'vae']);
  });

  it('selects the Vulkan build and the large model on Linux', () => {
    expect(filesFor(manifest, 'linux-x64-vulkan', 'q8').map((file) => file.id)).toEqual(['sd-cli-linux-x64-vulkan', 'diffusion-q8', 'text-encoder', 'vae']);
  });
});

describe('localTryOnPaths', () => {
  it('places everything under local-tryon in the data folder', () => {
    const paths = localTryOnPaths('/tmp/x');
    expect(paths.root).toBe('/tmp/x/local-tryon');
    expect(paths.sdCli).toBe('/tmp/x/local-tryon/bin/sd-cli');
    expect(paths.installed).toBe('/tmp/x/local-tryon/installed.json');
    expect(paths.declined).toBe('/tmp/x/local-tryon/declined');
    expect(paths.runs).toBe('/tmp/x/local-tryon/runs');
  });
});
