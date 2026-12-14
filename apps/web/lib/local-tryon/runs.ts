import { randomInt, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Category } from '@stilindex/core';
import sharp from 'sharp';
import type { TryOnErrorCode } from '@/lib/tryon/provider';
import { EngineError, type LocalEngine } from './engine';
import { ImageFetchError } from './fetch-image';
import { localTryOnPaths, type LocalTryOnPaths } from './paths';
import { realLocalEngine } from './select-engine';
import { buildLocalPrompt, buildReferences, outputSize, type RefPiece } from './references';

export type RunState =
  | { id: string; status: 'running'; note: string }
  | { id: string; status: 'done'; seed: number }
  | { id: string; status: 'failed'; code: TryOnErrorCode; message: string; pieceTitle?: string };

/** A piece of the look: where its picture comes from is the caller's business. */
export interface RunPiece {
  category: Category;
  title: string;
  load: () => Promise<Uint8Array>;
}

export interface RunManagerDeps {
  /** The backend that actually dresses the look on this computer. */
  engine: LocalEngine;
  paths: LocalTryOnPaths;
  now: () => number;
  timeoutMs: number;
  /** A running run nobody has asked about for this long is stopped: its tab was closed. */
  abandonAfterMs: number;
  /** Finished runs kept on disk. */
  keep?: number;
}

export interface RunManager {
  start(input: { photo: Uint8Array; pieces: RunPiece[] }): RunState | { busy: string };
  get(id: string): RunState | null;
  cancel(id: string): boolean;
  imagePath(id: string): string | null;
  /** Stops an abandoned run; called on a timer. */
  sweep(): void;
}

/** Run ids are UUIDs; anything else is refused before it can touch the disk. */
export const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const OUTPUT = 'out.png';
const PERSON_INPUT = 'person-input';

/** Why a run's signal was aborted, so the user sees the right reason. */
const ABORT_TIMEOUT = 'timeout';

class RunFailure extends Error {
  constructor(
    readonly code: TryOnErrorCode,
    message: string,
    readonly pieceTitle?: string,
  ) {
    super(message);
  }
}

/** Removes everything in a run folder except the finished image, the photo first among them. */
function deleteInputs(dir: string): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (name !== OUTPUT) rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/**
 * Runs local try-on jobs one at a time: the person photo and the pieces'
 * pictures go in, the engine dresses the look, one image comes out. The photo
 * and every other input are deleted when a run ends, however it ends, and
 * again at start-up in case the server was stopped mid-run.
 */
export function createRunManager(deps: RunManagerDeps): RunManager {
  const keep = deps.keep ?? 10;
  const states = new Map<string, RunState>();
  let current: { id: string; controller: AbortController; lastAsked: number; timer: ReturnType<typeof setTimeout> } | null = null;

  if (existsSync(deps.paths.runs)) {
    // Only run folders are ours to clean; skip stray files such as a .DS_Store
    // that Finder drops beside them, which would make deleteInputs' scandir throw.
    for (const entry of readdirSync(deps.paths.runs, { withFileTypes: true })) {
      if (entry.isDirectory()) deleteInputs(join(deps.paths.runs, entry.name));
    }
  }

  const runDir = (id: string) => join(deps.paths.runs, id);

  const setNote = (id: string, note: string) => {
    if (states.get(id)?.status === 'running') states.set(id, { id, status: 'running', note });
  };

  /** Deletes the oldest finished run folders beyond `keep`. */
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
      ? new RunFailure('timeout', `The run took longer than ${Math.max(1, Math.round(deps.timeoutMs / 60_000))} minutes and was stopped.`)
      : new RunFailure('timeout', 'The run was stopped.');

  async function execute(id: string, pieces: RunPiece[], signal: AbortSignal): Promise<RunState> {
    const dir = runDir(id);
    const status = await deps.engine.status();
    if (!status.usable) throw new RunFailure('local-missing', status.message);

    setNote(id, 'downloading the pieces’ pictures');
    const loaded: RefPiece[] = [];
    for (const piece of pieces) {
      if (signal.aborted) throw stoppedFailure(signal);
      try {
        loaded.push({ category: piece.category, bytes: await piece.load() });
      } catch (error) {
        const message =
          error instanceof ImageFetchError
            ? `The store did not let this computer download the picture of ${piece.title}.`
            : `The picture of ${piece.title} could not be read.`;
        throw new RunFailure('unreachable-image', message, piece.title);
      }
    }

    const person = new Uint8Array(readFileSync(join(dir, PERSON_INPUT)));
    let references: Awaited<ReturnType<typeof buildReferences>>;
    let size: { width: number; height: number };
    try {
      const meta = await sharp(person).metadata();
      size = outputSize(meta.width ?? 768, meta.height ?? 1024);
      references = await buildReferences(person, loaded, dir);
    } catch {
      throw new RunFailure('bad-answer', 'One of the pictures could not be prepared for the model.');
    }
    if (signal.aborted) throw stoppedFailure(signal);

    setNote(id, 'dressing the photo on this computer; this takes a few minutes');
    const seed = randomInt(0, 2 ** 31 - 1);
    const output = join(dir, OUTPUT);
    try {
      await deps.engine.generate({
        references: references.files,
        layout: references.layout,
        order: references.order,
        prompt: buildLocalPrompt(references.order, references.layout),
        size,
        seed,
        output,
        dir,
        signal,
      });
    } catch (error) {
      if (signal.aborted) throw stoppedFailure(signal);
      if (error instanceof EngineError) throw new RunFailure(error.code, error.message);
      throw new RunFailure('bad-answer', 'The model on this computer could not be run.');
    }
    if (!existsSync(output)) throw new RunFailure('bad-answer', 'The model on this computer finished without an image.');
    return { id, status: 'done', seed };
  }

  const clearCurrent = (id: string) => {
    if (current?.id === id) {
      clearTimeout(current.timer);
      current = null;
    }
  };

  return {
    start({ photo, pieces }) {
      if (current) return { busy: current.id };
      const id = randomUUID();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(ABORT_TIMEOUT), deps.timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
      current = { id, controller, lastAsked: deps.now(), timer };
      const state: RunState = { id, status: 'running', note: 'preparing the pieces' };
      states.set(id, state);

      const dir = runDir(id);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, PERSON_INPUT), photo);

      void execute(id, pieces, controller.signal)
        .catch((error: unknown): RunState => {
          if (error instanceof RunFailure) {
            return { id, status: 'failed', code: error.code, message: error.message, ...(error.pieceTitle ? { pieceTitle: error.pieceTitle } : {}) };
          }
          return { id, status: 'failed', code: 'bad-answer', message: 'The run on this computer failed.' };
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

    imagePath(id) {
      if (states.get(id)?.status !== 'done') return null;
      const path = join(runDir(id), OUTPUT);
      return existsSync(path) ? path : null;
    },

    sweep() {
      if (current && deps.now() - current.lastAsked > deps.abandonAfterMs) current.controller.abort();
    },
  };
}

const holder = globalThis as typeof globalThis & { __stilindexRuns?: RunManager };

const SWEEP_EVERY_MS = 5_000;

/** The app's one run manager, kept on globalThis like the database handle. */
export function runManager(): RunManager {
  if (!holder.__stilindexRuns) {
    const manager = createRunManager({
      engine: realLocalEngine(),
      paths: localTryOnPaths(),
      now: Date.now,
      timeoutMs: Number(process.env.STILINDEX_LOCAL_TRYON_TIMEOUT_MS) || 15 * 60_000,
      abandonAfterMs: 60_000,
    });
    setInterval(() => manager.sweep(), SWEEP_EVERY_MS).unref();
    holder.__stilindexRuns = manager;
  }
  return holder.__stilindexRuns;
}

/** Replaces the app's run manager, for route tests. */
export function useRunManager(manager: RunManager | undefined): void {
  holder.__stilindexRuns = manager;
}
