import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const workerRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(workerRoot, '../..');

/** Where the worker finds its backends, shared by the worker and its report so both describe the same ones. */
export function runnerPaths(): { agentBrowserBin: string; browserUseScript: string } {
  return {
    agentBrowserBin: resolve(workerRoot, 'node_modules/.bin/agent-browser'),
    browserUseScript: resolve(repoRoot, 'workers/browser-use/extract.py'),
  };
}
