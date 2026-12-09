/** The state of one studio step: idle, running (with an optional note), done, or failed. */
export type StepState = { kind: 'waiting' } | { kind: 'running'; note?: string } | { kind: 'done' } | { kind: 'failed'; message: string };
