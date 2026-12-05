import { execFile } from 'node:child_process';
import { RunnerError } from './types';

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface ExecOptions {
  timeoutMs: number;
  maxBytes: number;
  /** Extra environment variables for the child, on top of this process's own. */
  env?: Record<string, string>;
}

/**
 * Runs a program with an argument array. There is no shell in between, so a
 * URL or any other value is one argument whatever characters it holds.
 * Resolves with the exit code for the caller to judge; rejects only when the
 * program could not be run, ran too long or printed too much.
 */
export type Exec = (file: string, args: string[], options: ExecOptions) => Promise<ExecResult>;

export const realExec: Exec = (file, args, options) =>
  new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      {
        timeout: options.timeoutMs,
        maxBuffer: options.maxBytes,
        env: { ...process.env, ...options.env },
        windowsHide: true,
        encoding: 'utf8',
      },
      (error, stdout, stderr) => {
        if (!error) return resolve({ stdout, stderr, exitCode: 0 });

        const failure = error as NodeJS.ErrnoException & { killed?: boolean; code?: string | number };
        if (failure.code === 'ENOENT') return reject(new RunnerError('missing', `${file} was not found.`));
        if (failure.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
          return reject(new RunnerError('bad-output', `${file} produced more output than expected.`));
        }
        if (failure.killed) {
          return reject(new RunnerError('timeout', `${file} did not finish within ${Math.round(options.timeoutMs / 1000)} s.`));
        }
        resolve({ stdout, stderr, exitCode: typeof failure.code === 'number' ? failure.code : 1 });
      },
    );
  });

/** The last part of a program's error output, enough to say what went wrong. */
export const tail = (text: string, length = 300): string => text.trim().slice(-length);
