import { saveAnalysisRun } from '@stilindex/db';
import { getContext } from '@/lib/server/context';
import { createOllama } from './ollama';
import { createAnalysisRunManager, type AnalysisRunManager } from './runs';

let override: AnalysisRunManager | undefined;
let singleton: AnalysisRunManager | undefined;

/** Swaps the process-wide manager for a stand-in (tests only). */
export function useAnalysisRunManager(manager: AnalysisRunManager | undefined): void {
  override = manager;
}

/** The one analysis run manager for this process, saving finished reports to the local db. */
export function analysisRunManager(): AnalysisRunManager {
  if (override) return override;
  singleton ??= createAnalysisRunManager({
    ollama: createOllama(),
    save: (report) => saveAnalysisRun(getContext().db, report),
  });
  return singleton;
}
