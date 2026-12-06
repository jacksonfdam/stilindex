'use client';

import { useEffect, useId, useRef, useState } from 'react';

type Outcome = 'copied' | 'failed' | null;

// VoiceOver skips a message identical to the last one, so a repeat gets an invisible no-break space.
let lastMessage = '';

/**
 * A shell command with a button that copies it. The confirmation is a live
 * region beside the button, shown and hidden with opacity so it stays in the
 * accessibility tree. When the clipboard is unavailable, the command is
 * selected so it can be copied by hand.
 */
export function CopyCommand({ label, command }: { label: string; command: string }) {
  const id = useId();
  const code = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [message, setMessage] = useState('');

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const report = (result: Exclude<Outcome, null>) => {
    if (timer.current) clearTimeout(timer.current);
    let text = result === 'copied' ? 'Copied' : 'Copy failed. The command is selected: press Ctrl+C or ⌘C.';
    if (text === lastMessage) text += ' ';
    lastMessage = text;
    setOutcome(result);
    setMessage(text);
    timer.current = setTimeout(() => {
      setOutcome(null);
      setMessage('');
    }, result === 'copied' ? 2000 : 6000);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      report('copied');
    } catch {
      const element = code.current;
      if (element) window.getSelection()?.selectAllChildren(element);
      report('failed');
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <span id={`${id}-label`} className="text-xs text-muted-foreground">
        {label}
      </span>
      <div className="flex items-stretch gap-2">
        <pre className="min-w-0 flex-1 overflow-x-auto rounded-md border bg-card px-3 py-2.5 text-sm" aria-labelledby={`${id}-label`}>
          <code ref={code} className="price">
            {command}
          </code>
        </pre>
        <div className="relative flex">
          <button
            type="button"
            onClick={() => void copy()}
            aria-label={`Copy: ${command}`}
            data-outcome={outcome ?? undefined}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-input text-foreground hover:bg-secondary data-[outcome=copied]:border-primary data-[outcome=copied]:text-primary"
          >
            {outcome === 'copied' ? <CheckIcon /> : <CopyIcon />}
          </button>
          <span
            role="status"
            className={`pointer-events-none absolute right-0 top-full z-10 mt-1 w-max max-w-64 rounded-md border bg-popover px-2 py-1 text-xs transition-opacity motion-reduce:transition-none ${message ? 'opacity-100' : 'opacity-0'}`}
          >
            {message}
          </span>
        </div>
      </div>
    </div>
  );
}

function CopyIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
