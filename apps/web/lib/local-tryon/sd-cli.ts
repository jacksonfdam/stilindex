/**
 * The stable-diffusion.cpp command line for one FLUX.2 [klein] 4B edit, with
 * the settings its documentation gives for the distilled model. The option
 * names are checked against the pinned build's `--help` by the tests.
 */

export interface SdInput {
  files: { diffusion: string; textEncoder: string; vae: string };
  /** The person first, then the pieces or their grid. */
  references: string[];
  prompt: string;
  size: { width: number; height: number };
  seed: number;
  output: string;
}

export function sdArgs(input: SdInput): string[] {
  return [
    '--diffusion-model',
    input.files.diffusion,
    '--vae',
    input.files.vae,
    '--llm',
    input.files.textEncoder,
    ...input.references.flatMap((reference) => ['-r', reference]),
    '-p',
    input.prompt,
    '--cfg-scale',
    '1.0',
    '--steps',
    '4',
    '--sampling-method',
    'euler',
    '--offload-to-cpu',
    '-W',
    String(input.size.width),
    '-H',
    String(input.size.height),
    '-s',
    String(input.seed),
    '-o',
    input.output,
  ];
}

export interface SdFailure {
  code: 'local-memory' | 'local-missing' | 'bad-answer';
  message: string;
}

const OUT_OF_MEMORY = /out of memory|failed to allocate|MTLBuffer|ErrorOutOfDeviceMemory|insufficient memory/i;
const MISSING = /No such file|failed to load model|cannot open|not found/i;

/** What went wrong, from sd-cli's error output, worded for the studio. */
export function classifySdFailure(stderr: string, exitCode: number): SdFailure {
  if (OUT_OF_MEMORY.test(stderr)) {
    return { code: 'local-memory', message: 'This computer ran out of memory for the model. Close other apps and try again.' };
  }
  if (MISSING.test(stderr)) {
    return { code: 'local-missing', message: 'Local try-on files are missing. Run STILINDEX_LOCAL_TRYON=1 ./run.sh to repair it.' };
  }
  return { code: 'bad-answer', message: `The model on this computer stopped without an image (exit code ${exitCode}).` };
}
