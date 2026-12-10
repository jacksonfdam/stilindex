import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisRunManager, AnalysisRunState } from '@/lib/local-analysis/runs';
import { useAnalysisRunManager } from '@/lib/local-analysis/manager';
import { withTempDataDir } from '@/tests/temp-data-dir';
import { POST } from './route';

const status = vi.hoisted(() => ({ current: { available: true, model: 'llama3.2-vision' } as const }));
vi.mock('@/lib/local-analysis/status', () => ({ analysisStatus: async () => status.current }));

withTempDataDir();

const stubManager = (onStart: (photo: Buffer) => void = () => {}): AnalysisRunManager => ({
  start: (photo) => {
    onStart(photo);
    return 'run-id';
  },
  poll: (): AnalysisRunState => ({ status: 'running' }),
  cancel: () => {},
});

const photoForm = (bytes: Uint8Array, type = 'image/jpeg') => {
  const form = new FormData();
  form.set('photo', new File([bytes.buffer as ArrayBuffer], 'me.jpg', { type }));
  return new Request('http://127.0.0.1/api/analysis/local/runs', { method: 'POST', body: form });
};

// A minimal real JPEG header so sniffing passes.
const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);

afterEach(() => useAnalysisRunManager(undefined));

describe('POST /api/analysis/local/runs', () => {
  it('rejects a non-image upload before touching the model', async () => {
    let started = false;
    useAnalysisRunManager(stubManager(() => (started = true)));
    const response = await POST(photoForm(new Uint8Array([1, 2, 3, 4]), 'text/plain'));
    expect(response.status).toBe(400);
    expect(started).toBe(false);
  });

  it('starts a run for a valid photo', async () => {
    useAnalysisRunManager(stubManager());
    const response = await POST(photoForm(jpegBytes));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ id: 'run-id' });
  });
});
