import { z } from 'zod';
import manifestJson from './manifest.json';

/**
 * The files local try-on downloads, pinned to a commit or release, with the
 * size and SHA-256 each one must have. Nothing outside this list is ever
 * downloaded, and changing it means re-running the local try-on check.
 */

export const PLATFORMS = ['darwin-arm64', 'linux-x64-vulkan'] as const;
export type PlatformId = (typeof PLATFORMS)[number];
export type ModelSize = 'q8' | 'q4';

/** A path relative to the local try-on folder that cannot climb out of it. */
const RelativePath = z
  .string()
  .min(1)
  .refine((path) => !path.startsWith('/') && !path.split('/').includes('..'), 'must stay inside the local try-on folder');

const ManifestFileSchema = z.object({
  id: z.string().min(1),
  url: z.string().url().startsWith('https://'),
  bytes: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  path: RelativePath,
});

const SdCliFileSchema = ManifestFileSchema.extend({
  /** The program inside the archive, relative to its root. */
  binaryInArchive: RelativePath,
  /** The oldest macOS the build runs on (macOS builds only). */
  minMacOS: z.string().regex(/^\d+(\.\d+)*$/).optional(),
});

const ManifestSchema = z.object({
  version: z.number().int().positive(),
  sdCli: z.object({ 'darwin-arm64': SdCliFileSchema, 'linux-x64-vulkan': SdCliFileSchema }),
  diffusion: z.object({ q8: ManifestFileSchema, q4: ManifestFileSchema }),
  textEncoder: ManifestFileSchema,
  vae: ManifestFileSchema,
});

export type ManifestFile = z.infer<typeof ManifestFileSchema>;
export type SdCliFile = z.infer<typeof SdCliFileSchema>;
export type Manifest = z.infer<typeof ManifestSchema>;

/** The committed manifest, checked. A malformed manifest is a bug, so it throws. */
export function loadManifest(): Manifest {
  return ManifestSchema.parse(manifestJson);
}

/** Everything one machine needs, in download order: the program first, then the model files. */
export function filesFor(manifest: Manifest, platform: PlatformId, size: ModelSize): ManifestFile[] {
  return [manifest.sdCli[platform], manifest.diffusion[size], manifest.textEncoder, manifest.vae];
}
