/**
 * Offers to install local try-on: stable-diffusion.cpp and the FLUX.2 [klein]
 * 4B model files pinned in lib/local-tryon/manifest.json. Called by run.sh.
 *
 *   pnpm local-tryon                        ask, when this machine qualifies
 *   STILINDEX_LOCAL_TRYON=1 pnpm local-tryon   install without asking
 *   STILINDEX_LOCAL_TRYON=0 pnpm local-tryon   never install
 *
 * It always exits 0: STILINDEX starts whether or not local try-on is installed.
 */
import { existsSync, mkdirSync, statfsSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { realExec, RunnerError } from '@stilindex/parsers';
import { downloadVerified } from '../lib/local-tryon/download';
import { qualify, readMachineFacts } from '../lib/local-tryon/hardware';
import { decideInstall, gigabytes, installIsComplete, readInstalled, runInstall, type InstallPlan } from '../lib/local-tryon/install';
import { loadManifest, type ManifestFile } from '../lib/local-tryon/manifest';
import { localTryOnPaths } from '../lib/local-tryon/paths';

const paths = localTryOnPaths();

async function ask(question: string): Promise<boolean> {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await prompt.question(question)).trim());
  } finally {
    prompt.close();
  }
}

function describe(plan: InstallPlan, untested: boolean): void {
  console.log(plan.update ? 'An update for local try-on is available.' : 'This computer can run try-on locally: your photo never leaves it and no key is needed.');
  console.log('It downloads stable-diffusion.cpp and the FLUX.2 [klein] 4B model (Apache 2.0) into');
  console.log(`  ${paths.root}`);
  for (const file of plan.files) console.log(`  ${file.id.padEnd(24)} ${gigabytes(file.bytes)}`);
  console.log(`  ${'total'.padEnd(24)} ${gigabytes(plan.bytes)}`);
  if (untested) console.log('Local try-on has not been tried on this kind of machine yet. Please report how long a run takes.');
}

/** Prints progress at every 5 % of a file. */
function progressPrinter(file: ManifestFile): (done: number, total: number) => void {
  let shown = -1;
  return (done, total) => {
    const percent = Math.floor((done / total) * 20) * 5;
    if (percent === shown) return;
    shown = percent;
    process.stdout.write(`\r  ${file.id}: ${percent}%${percent === 100 ? '\n' : ''}`);
  };
}

async function unzip(archive: string, dest: string): Promise<void> {
  try {
    const { exitCode, stderr } = await realExec('unzip', ['-q', '-o', archive, '-d', dest], { timeoutMs: 120_000, maxBytes: 1_000_000 });
    if (exitCode !== 0) throw new Error(`unzip failed: ${stderr.trim().slice(-300)}`);
  } catch (error) {
    if (error instanceof RunnerError && error.code === 'missing') throw new Error('Install unzip and run ./run.sh again.');
    throw error;
  }
}

async function main(): Promise<void> {
  const manifest = loadManifest();
  mkdirSync(paths.root, { recursive: true });
  const stats = statfsSync(paths.root);
  const answer = process.env.STILINDEX_LOCAL_TRYON;
  // An install with a missing or damaged file counts as not installed, so it is offered (and repaired) again.
  const recorded = readInstalled(paths);
  const installed = recorded && installIsComplete(recorded, paths) ? recorded : null;

  const decision = decideInstall({
    qualification: qualify(await readMachineFacts(realExec), manifest),
    installed,
    declined: existsSync(paths.declined),
    answer: answer === '1' || answer === '0' ? answer : undefined,
    interactive: Boolean(process.stdin.isTTY),
    freeBytes: stats.bavail * stats.bsize,
    manifest,
    bytesOnDisk: (file) => {
      for (const path of [join(paths.root, file.path), `${join(paths.root, file.path)}.part`]) {
        if (existsSync(path)) return statSync(path).size;
      }
      return 0;
    },
  });

  if (decision.action === 'skip') {
    if (decision.message) console.log(decision.message);
    return;
  }

  describe(decision.plan, decision.untested);
  if (decision.action === 'ask' && !(await ask(`${decision.plan.update ? 'Update' : 'Install'} local try-on (about ${gigabytes(decision.plan.bytes)})? [y/N] `))) {
    if (!decision.plan.update) writeFileSync(paths.declined, '');
    console.log('Not installed. To install it later, run: STILINDEX_LOCAL_TRYON=1 ./run.sh');
    return;
  }

  await runInstall(decision.plan, {
    paths,
    download: (file, root) => downloadVerified(file, root, { onProgress: progressPrinter(file) }),
    unzip,
    exec: realExec,
    now: () => new Date(),
  });
  console.log('Local try-on is installed. The studio offers it first.');
}

main().catch((error: unknown) => {
  console.warn(`Local try-on could not be installed: ${error instanceof Error ? error.message : String(error)}`);
});
