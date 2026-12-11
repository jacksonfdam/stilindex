import { describe, expect, it } from 'vitest';
import type { StyleReport } from '@stilindex/core';
import type { Ollama } from './ollama';
import { createAnalysisRunManager } from './runs';

const report: StyleReport = {
  scoreOutof100: 80,
  styleDirection: { title: 'Modern Classic', summary: '' },
  facePresence: [],
  hair: { recommended: [], avoid: [] },
  grooming: [],
  silhouettes: { recommended: [], avoid: [] },
  palette: { neutrals: [], accents: [] },
  accessories: { recommended: [], avoid: [] },
  strengths: [],
  focusAreas: [],
  goldenRule: '',
};

const tick = () => new Promise((r) => setTimeout(r, 0));
const ollamaReturning = (text: string): Ollama => ({ analyze: async () => text, listModels: async () => [] });

async function settle(manager: ReturnType<typeof createAnalysisRunManager>, id: string) {
  for (let i = 0; i < 50; i += 1) {
    if (manager.poll(id).status !== 'running') return manager.poll(id);
    await tick();
  }
  return manager.poll(id);
}

describe('createAnalysisRunManager', () => {
  it('runs a photo to a saved report id', async () => {
    const saved: StyleReport[] = [];
    const manager = createAnalysisRunManager({
      ollama: ollamaReturning(JSON.stringify(report)),
      save: (r) => {
        saved.push(r);
        return 'run-1';
      },
    });
    const id = manager.start(Buffer.from('jpeg'));
    expect(await settle(manager, id)).toEqual({ status: 'done', runId: 'run-1' });
    expect(saved).toHaveLength(1);
  });

  it('retries once when the first output is unparseable, then succeeds', async () => {
    const outputs = ['not json', JSON.stringify(report)];
    const ollama: Ollama = { analyze: async () => outputs.shift()!, listModels: async () => [] };
    const manager = createAnalysisRunManager({ ollama, save: () => 'run-2' });
    const id = manager.start(Buffer.from('jpeg'));
    expect(await settle(manager, id)).toEqual({ status: 'done', runId: 'run-2' });
  });

  it('fails when the model output cannot be parsed twice', async () => {
    const manager = createAnalysisRunManager({ ollama: ollamaReturning('not json'), save: () => 'x' });
    const id = manager.start(Buffer.from('jpeg'));
    expect((await settle(manager, id)).status).toBe('failed');
  });

  it('refuses a second run while one is in flight', async () => {
    const manager = createAnalysisRunManager({
      ollama: { analyze: () => new Promise<string>(() => {}), listModels: async () => [] },
      save: () => 'x',
    });
    manager.start(Buffer.from('jpeg'));
    expect(() => manager.start(Buffer.from('jpeg'))).toThrow();
  });
});
