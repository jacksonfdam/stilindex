import { join } from 'node:path';
import { resolveDataDir } from '@stilindex/db';

export interface Local3dPaths {
  /** Everything local 3D keeps: `<data>/local-3d`. */
  root: string;
  /** One folder per build. */
  runs: string;
}

export function local3dPaths(dataDir: string = resolveDataDir()): Local3dPaths {
  const root = join(dataDir, 'local-3d');
  return { root, runs: join(root, 'runs') };
}
