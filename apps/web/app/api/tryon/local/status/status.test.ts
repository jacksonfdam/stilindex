import { describe, expect, it } from 'vitest';
import { withTempDataDir } from '@/tests/temp-data-dir';
import { GET } from './route';

withTempDataDir();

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
});
