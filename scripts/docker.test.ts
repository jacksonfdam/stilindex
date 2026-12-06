import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const hasDocker = spawnSync('docker', ['compose', 'version'], { encoding: 'utf8' }).status === 0;

interface ComposeConfig {
  services: Record<string, { environment?: Record<string, string>; env_file?: unknown }>;
}

const config = (...files: string[]): ComposeConfig => {
  const args = ['compose', ...files.flatMap((file) => ['-f', file]), 'config', '--format', 'json'];
  const result = spawnSync('docker', args, { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr);
  return JSON.parse(result.stdout) as ComposeConfig;
};

describe.skipIf(!hasDocker)('docker compose', () => {
  it('pins the in-container Chromium and data folder so a .env written for run.sh cannot override them', () => {
    // Compose gives env_file values precedence over the image's ENV, but not over `environment`.
    for (const files of [['docker-compose.yml'], ['docker-compose.yml', 'docker/compose.full.yml']]) {
      const { services } = config(...files);
      for (const name of ['web', 'worker']) {
        expect(services[name]?.environment).toMatchObject({
          AGENT_BROWSER_EXECUTABLE_PATH: '/usr/bin/chromium',
          STILINDEX_DATA_DIR: '/data',
        });
      }
    }
  });
});
