import { join } from 'node:path';
import { resolveDataDir } from '@stilindex/db';

export interface LocalTryOnPaths {
  /** Everything local try-on keeps: `<data>/local-tryon`. */
  root: string;
  /** The unpacked stable-diffusion.cpp build. */
  bin: string;
  sdCli: string;
  models: string;
  /** One folder per run. */
  runs: string;
  /** Written last by the installer; the app trusts nothing else. */
  installed: string;
  /** Present when the user said no to the first offer. */
  declined: string;
}

export function localTryOnPaths(dataDir: string = resolveDataDir()): LocalTryOnPaths {
  const root = join(dataDir, 'local-tryon');
  return {
    root,
    bin: join(root, 'bin'),
    sdCli: join(root, 'bin', 'sd-cli'),
    models: join(root, 'models'),
    runs: join(root, 'runs'),
    installed: join(root, 'installed.json'),
    declined: join(root, 'declined'),
  };
}
