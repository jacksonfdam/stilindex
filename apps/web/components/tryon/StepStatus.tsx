import type { ReactNode } from 'react';

export type StepState = { kind: 'waiting' } | { kind: 'running'; note?: string } | { kind: 'done' } | { kind: 'failed'; message: string };

const MARK: Record<StepState['kind'], { icon: string; label: string; tone: string }> = {
  waiting: { icon: '○', label: 'Waiting', tone: 'text-muted-foreground' },
  running: { icon: '◌', label: 'Working', tone: 'text-primary' },
  done: { icon: '✓', label: 'Done', tone: 'text-primary' },
  failed: { icon: '⚠', label: 'Failed', tone: 'text-warning' },
};

/** One numbered step of the studio, with its state in words and an icon. */
export function StepStatus({ number, title, state, children }: { number: number; title: string; state: StepState; children?: ReactNode }) {
  const mark = MARK[state.kind];
  return (
    <section aria-labelledby={`step-${number}`} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <h2 id={`step-${number}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base font-semibold">
        <span className="price text-muted-foreground">{number}</span>
        {title}
        <span className={`text-sm font-normal ${mark.tone}`}>
          <span aria-hidden="true">{mark.icon} </span>
          {mark.label}
          {state.kind === 'running' && state.note ? `: ${state.note}` : ''}
        </span>
      </h2>
      {state.kind === 'failed' && (
        <p role="alert" className="text-sm text-warning">
          <span className="sr-only">Error: </span>
          {state.message}
        </p>
      )}
      {children}
    </section>
  );
}
