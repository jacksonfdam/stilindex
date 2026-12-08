import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { realExec, RunnerError, type Exec } from '@stilindex/parsers';
import { qualify, readMachineFacts, type MachineFacts } from './hardware';
import { EngineError, type GenerateInput, type LocalEngine } from './engine';
import { gigabytes, installIsComplete, readInstalled } from './install';
import { filesFor, loadManifest, type Manifest } from './manifest';
import { localTryOnPaths, type LocalTryOnPaths } from './paths';
import { classifySdFailure, sdArgs } from './sd-cli';
import type { LocalStatus } from './status';

const REPAIR = 'Local try-on is incomplete. Run STILINDEX_LOCAL_TRYON=1 ./run.sh to repair it.';

/** A generous backstop; the run manager stops a run at its own time limit well before this. */
const EXEC_BACKSTOP_MS = 30 * 60_000;

export interface SdCliEngineDeps {
  exec: Exec;
  paths: LocalTryOnPaths;
  manifest: Manifest;
  facts: () => Promise<MachineFacts>;
}

async function computeStatus({ exec, paths, manifest, facts }: SdCliEngineDeps): Promise<LocalStatus> {
  const qualification = qualify(await facts(), manifest);
  if (!qualification.ok) return { usable: false, code: 'unsupported', message: qualification.reason };

  const record = readInstalled(paths);
  if (!record) {
    const bytes = filesFor(manifest, qualification.platform, qualification.size).reduce((sum, file) => sum + file.bytes, 0);
    return {
      usable: false,
      code: 'not-installed',
      message: `Local try-on is not installed. Run STILINDEX_LOCAL_TRYON=1 ./run.sh to install it (about ${gigabytes(bytes)}).`,
    };
  }
  if (record.manifestVersion !== manifest.version) return { usable: false, code: 'outdated', message: 'Run ./run.sh to update local try-on.' };
  if (!installIsComplete(record, paths)) return { usable: false, code: 'broken', message: REPAIR };

  try {
    const { stdout, exitCode } = await exec(paths.sdCli, ['--version'], { timeoutMs: 30_000, maxBytes: 64_000 });
    if (exitCode !== 0) return { usable: false, code: 'broken', message: REPAIR };
    return { usable: true, untested: qualification.untested, version: stdout.trim().split('\n')[0] ?? '' };
  } catch {
    return { usable: false, code: 'broken', message: REPAIR };
  }
}

async function generate(deps: SdCliEngineDeps, input: GenerateInput): Promise<void> {
  const record = readInstalled(deps.paths);
  const fileOf = (match: (fileId: string) => boolean): string => {
    const file = record?.files.find((entry) => match(entry.id));
    if (!file) throw new EngineError('local-missing', 'Local try-on files are missing. Run STILINDEX_LOCAL_TRYON=1 ./run.sh to repair it.');
    return join(deps.paths.root, file.path);
  };
  const files = {
    diffusion: fileOf((fileId) => fileId.startsWith('diffusion-')),
    textEncoder: fileOf((fileId) => fileId === 'text-encoder'),
    vae: fileOf((fileId) => fileId === 'vae'),
  };

  let result: { stderr: string; exitCode: number };
  try {
    result = await deps.exec(
      deps.paths.sdCli,
      sdArgs({ files, references: input.references, prompt: input.prompt, size: input.size, seed: input.seed, output: input.output }),
      { timeoutMs: EXEC_BACKSTOP_MS, maxBytes: 8_000_000, signal: input.signal },
    );
  } catch (error) {
    if (error instanceof RunnerError && (error.code === 'cancelled' || error.code === 'timeout')) {
      throw new EngineError('timeout', 'The run was stopped.');
    }
    if (error instanceof RunnerError && error.code === 'missing') {
      throw new EngineError('local-missing', 'Local try-on files are missing. Run STILINDEX_LOCAL_TRYON=1 ./run.sh to repair it.');
    }
    throw new EngineError('bad-answer', 'The model on this computer could not be run.');
  }
  if (result.exitCode !== 0) {
    const failure = classifySdFailure(result.stderr, result.exitCode);
    throw new EngineError(failure.code, failure.message);
  }
  if (!existsSync(input.output)) throw new EngineError('bad-answer', 'The model on this computer finished without an image.');
}

/** The engine that runs the bundled stable-diffusion.cpp build. */
export function createSdCliEngine(deps: SdCliEngineDeps): LocalEngine {
  return {
    status: () => computeStatus(deps),
    generate: (input) => generate(deps, input),
  };
}

/** The sd-cli engine wired to the real machine. Data-dir paths are read on each call, not captured. */
export function realSdCliEngine(): LocalEngine {
  const deps = (): SdCliEngineDeps => ({
    exec: realExec,
    paths: localTryOnPaths(),
    manifest: loadManifest(),
    facts: () => readMachineFacts(realExec),
  });
  return {
    status: () => computeStatus(deps()),
    generate: (input) => generate(deps(), input),
  };
}
