import { realExec, type Exec } from '@stilindex/parsers';
import { qualify, readMachineFacts, type MachineFacts } from './hardware';
import { gigabytes, installIsComplete, readInstalled } from './install';
import { filesFor, loadManifest, type Manifest } from './manifest';
import { localTryOnPaths, type LocalTryOnPaths } from './paths';

export type LocalStatus =
  | { usable: true; untested: boolean; version: string }
  | { usable: false; code: 'unsupported' | 'not-installed' | 'outdated' | 'broken'; message: string };

export interface StatusDeps {
  exec: Exec;
  paths: LocalTryOnPaths;
  manifest: Manifest;
  facts: () => Promise<MachineFacts>;
}

const REPAIR = 'Local try-on is incomplete. Run STILINDEX_LOCAL_TRYON=1 ./run.sh to repair it.';

let cached: Promise<LocalStatus> | null = null;

/** Forgets the remembered answer, for tests. The installer runs before the app starts, so the app never needs it. */
export function resetStatusCache(): void {
  cached = null;
}

async function computeStatus({ exec, paths, manifest, facts }: StatusDeps): Promise<LocalStatus> {
  const qualification = qualify(await facts(), manifest);
  if (!qualification.ok) return { usable: false, code: 'unsupported', message: qualification.reason };

  const record = readInstalled(paths);
  if (!record) {
    const bytes = filesFor(manifest, qualification.platform, qualification.size).reduce((sum, file) => sum + file.bytes, 0);
    return {
      usable: false,
      code: 'not-installed',
      message: `Local try-on is not installed. Run STILINDEX_LOCAL_TRYON=1 ./run.sh to install it (about ${gigabytes(bytes)}).`,
    };
  }
  if (record.manifestVersion !== manifest.version) return { usable: false, code: 'outdated', message: 'Run ./run.sh to update local try-on.' };
  if (!installIsComplete(record, paths)) return { usable: false, code: 'broken', message: REPAIR };

  try {
    const { stdout, exitCode } = await exec(paths.sdCli, ['--version'], { timeoutMs: 30_000, maxBytes: 64_000 });
    if (exitCode !== 0) return { usable: false, code: 'broken', message: REPAIR };
    return { usable: true, untested: qualification.untested, version: stdout.trim().split('\n')[0] ?? '' };
  } catch {
    return { usable: false, code: 'broken', message: REPAIR };
  }
}

/**
 * Whether local try-on can run on this machine right now, and if not, why
 * and what to do. Worked out once per process: the installer runs before the
 * app starts.
 */
export function localTryOnStatus(deps?: StatusDeps): Promise<LocalStatus> {
  cached ??= computeStatus(
    deps ?? { exec: realExec, paths: localTryOnPaths(), manifest: loadManifest(), facts: () => readMachineFacts(realExec) },
  );
  return cached;
}
