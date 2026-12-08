import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { localTryOnPaths } from '@/lib/local-tryon/paths';
import { useRunManager } from '@/lib/local-tryon/runs';
import { withTempDataDir } from '@/tests/temp-data-dir';
import { GET } from './route';

withTempDataDir();

afterEach(() => useRunManager(undefined));

describe('GET /api/tryon/local/status', () => {
  it('answers 200 with whether local try-on is usable', async () => {
    const response = await GET(new Request('http://127.0.0.1/api/tryon/local/status'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { usable: boolean; code?: string; message?: string };
    // A fresh data folder never holds an install, whatever machine runs the test.
    expect(body.usable).toBe(false);
    expect(['unsupported', 'not-installed']).toContain(body.code);
    expect(typeof body.message).toBe('string');
  });

  // The studio asks for the status every time it opens, so a photo left by a server stopped mid-run goes then.
  it('deletes the inputs a stopped server left behind', async () => {
    useRunManager(undefined);
    const left = join(localTryOnPaths().runs, '0b6ea9a0-46b4-4e35-9e7a-2cbd3c43a6cb');
    mkdirSync(left, { recursive: true });
    writeFileSync(join(left, 'person-input'), 'photo');
    writeFileSync(join(left, 'out.png'), 'image');
    await GET(new Request('http://127.0.0.1/api/tryon/local/status'));
    expect(existsSync(join(left, 'person-input'))).toBe(false);
    expect(existsSync(join(left, 'out.png'))).toBe(true);
  });
});
