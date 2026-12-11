import { randomUUID } from 'node:crypto';
import type { StyleReport } from '@stilindex/core';
import type { Ollama } from './ollama';
import { parseReport } from './parse';

/** Where one analysis run is in its life. */
export type AnalysisRunState =
  | { status: 'running' }
  | { status: 'done'; runId: string }
  | { status: 'failed'; message: string };

export interface AnalysisRunManagerDeps {
  ollama: Ollama;
  /** Persists a finished report and returns its stored run id. */
  save: (report: StyleReport) => string;
}

export interface AnalysisRunManager {
  /** Starts analysing one JPEG. Throws when a run is already in flight. Returns the run's id. */
  start(photo: Buffer): string;
  poll(id: string): AnalysisRunState;
  /** Abandons the run with this id, if any. */
  cancel(id: string): void;
}

/** Thrown when a second analysis is asked for while one is running. */
export class AnalysisBusyError extends Error {
  constructor() {
    super('An analysis is already running on this computer.');
    this.name = 'AnalysisBusyError';
  }
}

export function createAnalysisRunManager(deps: AnalysisRunManagerDeps): AnalysisRunManager {
  const states = new Map<string, AnalysisRunState>();
  let active: string | null = null;

  return {
    start(photo) {
      if (active && states.get(active)?.status === 'running') throw new AnalysisBusyError();
      const id = randomUUID();
      active = id;
      states.set(id, { status: 'running' });

      void (async () => {
        const base64 = photo.toString('base64');
        try {
          // Vision models sometimes wrap or truncate the JSON; give it one more try before failing.
          let parsed = parseReport(await deps.ollama.analyze(base64));
          if (!parsed.ok) parsed = parseReport(await deps.ollama.analyze(base64));
          if (!parsed.ok) {
            states.set(id, { status: 'failed', message: 'The model did not return a usable report. Try another photo.' });
            return;
          }
          states.set(id, { status: 'done', runId: deps.save(parsed.report) });
        } catch (error) {
          states.set(id, { status: 'failed', message: error instanceof Error ? error.message : 'Analysis failed.' });
        }
      })();

      return id;
    },

    poll(id) {
      return states.get(id) ?? { status: 'failed', message: 'This analysis is no longer available.' };
    },

    cancel(id) {
      states.delete(id);
      if (active === id) active = null;
    },
  };
}
