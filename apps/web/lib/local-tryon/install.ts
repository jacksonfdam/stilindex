import { chmodSync, existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { tail, type Exec } from '@stilindex/parsers';
import { z } from 'zod';
import type { Qualification } from './hardware';
import { filesFor, PLATFORMS, type Manifest, type ManifestFile, type ModelSize, type PlatformId } from './manifest';
import type { LocalTryOnPaths } from './paths';

const InstalledRecordSchema = z.object({
  manifestVersion: z.number().int(),
  platform: z.enum(PLATFORMS),
  size: z.enum(['q8', 'q4']),
  files: z.array(z.object({ id: z.string(), path: z.string(), bytes: z.number(), sha256: z.string() })),
  installedAt: z.string(),
});

/** What `installed.json` says: the only proof the app accepts that local try-on is installed. */
export type InstalledRecord = z.infer<typeof InstalledRecordSchema>;

export interface InstallPlan {
  manifestVersion: number;
  platform: PlatformId;
  size: ModelSize;
  binaryInArchive: string;
  files: ManifestFile[];
  bytes: number;
  update: boolean;
}

export type InstallDecision = { action: 'skip'; message: string } | { action: 'ask' | 'install'; plan: InstallPlan; untested: boolean };

const GiB = 1024 ** 3;
/** Room left over after the download, for the run folders and the rest of the system. */
const HEADROOM_BYTES = GiB;

export const gigabytes = (bytes: number): string => `${(bytes / 1e9).toFixed(1)} GB`;

export function readInstalled(paths: Pick<LocalTryOnPaths, 'installed'>): InstalledRecord | null {
  try {
    const parsed = InstalledRecordSchema.safeParse(JSON.parse(readFileSync(paths.installed, 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Whether to install, ask, or leave it, from the machine, what is installed and what the user said. */
export function decideInstall(input: {
  qualification: Qualification;
  installed: InstalledRecord | null;
  declined: boolean;
  answer: '1' | '0' | undefined;
  interactive: boolean;
  freeBytes: number;
  manifest: Manifest;
  /** Bytes of a file already in place or partly downloaded, so a resume needs only the rest. */
  bytesOnDisk?: (file: ManifestFile) => number;
}): InstallDecision {
  const { qualification, installed, manifest } = input;
  if (!qualification.ok) return { action: 'skip', message: qualification.reason };
  if (installed?.manifestVersion === manifest.version) return { action: 'skip', message: '' };
  if (input.answer === '0') return { action: 'skip', message: 'Local try-on was not installed (STILINDEX_LOCAL_TRYON=0).' };

  const files = filesFor(manifest, qualification.platform, qualification.size);
  const plan: InstallPlan = {
    manifestVersion: manifest.version,
    platform: qualification.platform,
    size: qualification.size,
    binaryInArchive: manifest.sdCli[qualification.platform].binaryInArchive,
    files,
    bytes: files.reduce((sum, file) => sum + file.bytes, 0),
    update: installed !== null,
  };

  const onDisk = input.bytesOnDisk ?? (() => 0);
  const stillNeeded = files.reduce((sum, file) => sum + Math.max(0, file.bytes - Math.min(file.bytes, onDisk(file))), 0);
  if (input.freeBytes < stillNeeded + HEADROOM_BYTES) {
    return {
      action: 'skip',
      message: `Local try-on needs about ${gigabytes(stillNeeded + HEADROOM_BYTES)} of free disk space; there is ${gigabytes(input.freeBytes)} free.`,
    };
  }
  if (input.answer === '1') return { action: 'install', plan, untested: qualification.untested };
  if (input.declined && !plan.update) {
    return { action: 'skip', message: 'Local try-on is not installed. To install it later, run: STILINDEX_LOCAL_TRYON=1 ./run.sh' };
  }
  if (!input.interactive) return { action: 'skip', message: '' };
  return { action: 'ask', plan, untested: qualification.untested };
}

/**
 * Whether every file the record lists is still there at its recorded size,
 * and the program is in place. Sizes only: hashing 7 GB on every check would
 * take too long, and the hashes were checked when the files were downloaded.
 */
export function installIsComplete(record: InstalledRecord, paths: Pick<LocalTryOnPaths, 'root' | 'sdCli'>): boolean {
  if (!existsSync(paths.sdCli)) return false;
  return record.files.every((file) => {
    const path = inside(paths.root, file.path);
    try {
      return path !== null && statSync(path).size === file.bytes;
    } catch {
      return false;
    }
  });
}

export interface InstallDeps {
  paths: LocalTryOnPaths;
  download: (file: ManifestFile, root: string) => Promise<void>;
  unzip: (archive: string, dest: string) => Promise<void>;
  exec: Exec;
  now: () => Date;
}

/** A path from a record, resolved inside the local try-on folder, or null when it would leave it. */
function inside(root: string, relative: string): string | null {
  const path = resolve(root, relative);
  return path.startsWith(root + sep) ? path : null;
}

/**
 * Downloads and checks every file, unpacks the program, makes sure it runs,
 * and only then writes `installed.json`. Any failure throws before that, so
 * a half-finished install is never taken for a finished one.
 */
export async function runInstall(plan: InstallPlan, deps: InstallDeps): Promise<InstalledRecord> {
  const { paths } = deps;
  const previous = readInstalled(paths);

  // The program comes first: if it cannot run here, nothing else (about 7 GB) is downloaded.
  const [archive, ...models] = plan.files;
  if (!archive) throw new Error('The install plan lists no files.');
  await deps.download(archive, paths.root);

  // The archive holds the program and the libraries it loads from its own folder: unpack all of it.
  const unpacked = `${paths.bin}.new`;
  rmSync(unpacked, { recursive: true, force: true });
  await deps.unzip(join(paths.root, archive.path), unpacked);
  const program = join(unpacked, plan.binaryInArchive);
  if (!existsSync(program)) throw new Error(`The sd-cli archive does not contain ${plan.binaryInArchive}.`);
  chmodSync(program, 0o755);
  rmSync(paths.bin, { recursive: true, force: true });
  renameSync(unpacked, paths.bin);

  let version: { stdout: string; stderr: string; exitCode: number };
  try {
    version = await deps.exec(join(paths.bin, plan.binaryInArchive), ['--version'], { timeoutMs: 30_000, maxBytes: 64_000 });
  } catch (error) {
    throw new Error(`sd-cli could not be started: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (version.exitCode !== 0) throw new Error(`sd-cli could not be started: ${tail(version.stderr) || `exit code ${version.exitCode}`}`);

  for (const file of models) await deps.download(file, paths.root);

  const record: InstalledRecord = {
    manifestVersion: plan.manifestVersion,
    platform: plan.platform,
    size: plan.size,
    files: plan.files.map(({ id, path, bytes, sha256 }) => ({ id, path, bytes, sha256 })),
    installedAt: deps.now().toISOString(),
  };

  const kept = new Set(record.files.map((file) => file.path));
  for (const old of previous?.files ?? []) {
    const path = kept.has(old.path) ? null : inside(paths.root, old.path);
    if (path) rmSync(path, { force: true });
  }

  writeFileSync(`${paths.installed}.tmp`, `${JSON.stringify(record, null, 2)}\n`);
  renameSync(`${paths.installed}.tmp`, paths.installed);
  rmSync(paths.declined, { force: true });
  return record;
}
