import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const WORKSPACE_MARKER = 'pnpm-workspace.yaml';

/**
 * Where STILINDEX keeps its local files (database, owned-item photos, sample catalog).
 * `STILINDEX_DATA_DIR` wins; otherwise it is the `data` directory at the workspace root,
 * found by walking up from the working directory.
 */
export function resolveDataDir(): string {
  const configured = process.env.STILINDEX_DATA_DIR;
  if (configured) return configured;

  let dir = process.cwd();
  for (;;) {
    if (existsSync(join(dir, WORKSPACE_MARKER))) return join(dir, 'data');
    const parent = dirname(dir);
    if (parent === dir) return join(process.cwd(), 'data');
    dir = parent;
  }
}
