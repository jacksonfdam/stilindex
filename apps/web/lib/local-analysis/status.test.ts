import { describe, expect, it } from 'vitest';
import type { Ollama } from './ollama';
import { analysisStatus } from './status';

const ollamaWith = (listModels: () => Promise<string[]>): Ollama => ({ listModels, analyze: async () => '' });

describe('analysisStatus', () => {
  it('reports ollama-down when the daemon is unreachable', async () => {
    const status = await analysisStatus({
      ollama: ollamaWith(async () => {
        throw new Error('ECONNREFUSED');
      }),
      model: 'llama3.2-vision',
    });
    expect(status).toEqual({ available: false, reason: 'ollama-down' });
  });

  it('reports model-missing when the vision model is not pulled', async () => {
    const status = await analysisStatus({ ollama: ollamaWith(async () => ['llava']), model: 'llama3.2-vision' });
    expect(status).toEqual({ available: false, reason: 'model-missing' });
  });

  it('is available when the model is installed, matching a tagged name', async () => {
    const status = await analysisStatus({
      ollama: ollamaWith(async () => ['llama3.2-vision:latest']),
      model: 'llama3.2-vision',
    });
    expect(status).toEqual({ available: true, model: 'llama3.2-vision' });
  });
});
