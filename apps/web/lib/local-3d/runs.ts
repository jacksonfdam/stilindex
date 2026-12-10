import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TryOnErrorCode } from '@/lib/tryon/provider';
import { Model3dError, type Local3dEngine } from './engine';
import { local3dPaths, type Local3dPaths } from './paths';
import { realLocal3dEngine } from './select-engine';

export type Model3dRunState =
  | { id: string; status: 'running'; note: string }
  | { id: string; status: 'done' }
  | { id: string; status: 'failed'; code: TryOnErrorCode; message: string };

export interface Model3dRunManagerDeps {
  /** The backend that builds the model on this computer. */
  engine: Local3dEngine;
  paths: Local3dPaths;
  now: () => number;
  timeoutMs: number;
  /** A running build nobody has asked about for this long is stopped: its tab was closed. */
  abandonAfterMs: number;
  /** Finished builds kept on disk. */
  keep?: number;
}

export interface Model3dRunManager {
  start(input: { image: Uint8Array; segment?: 'upper' | 'lower' | 'full' }): Model3dRunState | { busy: string };
  get(id: string): Model3dRunState | null;
  cancel(id: string): boolean;
  glbPath(id: string): string | null;
  /** Stops an abandoned build; called on a timer. */
  sweep(): void;
}

/** Run ids are UUIDs; anything else is refused before it can touch the disk. */
export const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const OUTPUT = 'out.glb';
const INPUT = 'input.png';
const ABORT_TIMEOUT = 'timeout';

class RunFailure extends Error {
  constructor(
    readonly code: TryOnErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** Removes everything in a run folder except the finished model. */
function deleteInputs(dir: string): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (name !== OUTPUT) rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/**
 * Builds local 3D models one at a time: one look image goes in, one `.glb`
 * comes out. The image and every other input are deleted when a build ends,
 * however it ends, and again at start-up in case the server was stopped
 * mid-build.
 */
export function createModel3dRunManager(deps: Model3dRunManagerDeps): Model3dRunManager {
  const keep = deps.keep ?? 10;
  const states = new Map<string, Model3dRunState>();
  let current: { id: string; controller: AbortController; lastAsked: number; timer: ReturnType<typeof setTimeout> } | null = null;

  if (existsSync(deps.paths.runs)) {
    for (const name of readdirSync(deps.paths.runs)) deleteInputs(join(deps.paths.runs, name));
  }

  const runDir = (id: string) => join(deps.paths.runs, id);

  const setNote = (id: string, note: string) => {
    if (states.get(id)?.status === 'running') states.set(id, { id, status: 'running', note });
  };

  const prune = () => {
    if (!existsSync(deps.paths.runs)) return;
    const finished = readdirSync(deps.paths.runs)
      .filter((name) => name !== current?.id)
      .map((name) => ({ name, time: statSync(join(deps.paths.runs, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time);
    for (const old of finished.slice(keep)) {
      rmSync(join(deps.paths.runs, old.name), { recursive: true, force: true });
      states.delete(old.name);
    }
  };

  const stoppedFailure = (signal: AbortSignal): RunFailure =>
    signal.reason === ABORT_TIMEOUT
      ? new RunFailure('timeout', `The build took longer than ${Math.max(1, Math.round(deps.timeoutMs / 60_000))} minutes and was stopped.`)
      : new RunFailure('timeout', 'The build was stopped.');

  async function execute(id: string, signal: AbortSignal, segment?: 'upper' | 'lower' | 'full'): Promise<Model3dRunState> {
    const dir = runDir(id);
    const status = await deps.engine.status();
    if (!status.usable) throw new RunFailure('local-missing', status.message);
    if (signal.aborted) throw stoppedFailure(signal);

    setNote(id, 'building the 3D model on this computer; this takes a minute or two');
    const output = join(dir, OUTPUT);
    try {
      await deps.engine.generate({ image: join(dir, INPUT), output, dir, segment, signal });
    } catch (error) {
      if (signal.aborted) throw stoppedFailure(signal);
      if (error instanceof Model3dError) throw new RunFailure(error.code, error.message);
      throw new RunFailure('bad-answer', 'The 3D build on this computer could not be run.');
    }
    if (!existsSync(output)) throw new RunFailure('bad-answer', 'The 3D build finished without a model.');
    return { id, status: 'done' };
  }

  const clearCurrent = (id: string) => {
    if (current?.id === id) {
      clearTimeout(current.timer);
      current = null;
    }
  };

  return {
    start({ image, segment }) {
      if (current) return { busy: current.id };
      const id = randomUUID();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(ABORT_TIMEOUT), deps.timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
      current = { id, controller, lastAsked: deps.now(), timer };
      const state: Model3dRunState = { id, status: 'running', note: 'preparing the build' };
      states.set(id, state);

      const dir = runDir(id);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, INPUT), image);

      void execute(id, controller.signal, segment)
        .catch((error: unknown): Model3dRunState => {
          if (error instanceof RunFailure) return { id, status: 'failed', code: error.code, message: error.message };
          return { id, status: 'failed', code: 'bad-answer', message: 'The 3D build on this computer failed.' };
        })
        .then((final) => {
          deleteInputs(dir);
          states.set(id, final);
          clearCurrent(id);
          prune();
        });
      return state;
    },

    get(id) {
      if (current?.id === id) current.lastAsked = deps.now();
      return states.get(id) ?? null;
    },

    cancel(id) {
      if (current?.id !== id) return false;
      current.controller.abort();
      return true;
    },

    glbPath(id) {
      if (states.get(id)?.status !== 'done') return null;
      const path = join(runDir(id), OUTPUT);
      return existsSync(path) ? path : null;
    },

    sweep() {
      if (current && deps.now() - current.lastAsked > deps.abandonAfterMs) current.controller.abort();
    },
  };
}

const holder = globalThis as typeof globalThis & { __stilindexRuns3d?: Model3dRunManager };

const SWEEP_EVERY_MS = 5_000;

/** The app's one local 3D run manager, kept on globalThis like the database handle. */
export function model3dRunManager(): Model3dRunManager {
  if (!holder.__stilindexRuns3d) {
    const manager = createModel3dRunManager({
      engine: realLocal3dEngine(),
      paths: local3dPaths(),
      now: Date.now,
      timeoutMs: Number(process.env.STILINDEX_LOCAL_3D_TIMEOUT_MS || process.env.STILINDEX_MODLY_TIMEOUT_MS) || 15 * 60_000,
      abandonAfterMs: 60_000,
    });
    setInterval(() => manager.sweep(), SWEEP_EVERY_MS).unref();
    holder.__stilindexRuns3d = manager;
  }
  return holder.__stilindexRuns3d;
}

/** Replaces the app's local 3D run manager, for route tests. */
export function useModel3dRunManager(manager: Model3dRunManager | undefined): void {
  holder.__stilindexRuns3d = manager;
}
