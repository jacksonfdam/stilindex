'use client';

import { useId, useState, type KeyboardEvent } from 'react';

const MAX_TAGS = 30;
const MAX_LENGTH = 40;

interface TagInputProps {
  label: string;
  /** Explains what to type, shown under the label. */
  hint?: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}

/** A list of short free-text entries: type one, press Enter or Add; remove any with its own button. */
export function TagInput({ label, hint, values, onChange, placeholder }: TagInputProps) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const full = values.length >= MAX_TAGS;

  const add = () => {
    const tag = draft.trim().toLowerCase();
    if (tag === '' || full) return;
    if (!values.includes(tag)) onChange([...values, tag]);
    setDraft('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter while an input method is composing confirms the composition; it must not add a tag.
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    add();
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={draft}
          maxLength={MAX_LENGTH}
          placeholder={placeholder}
          disabled={full}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          className="min-h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-base"
        />
        <button
          type="button"
          onClick={add}
          disabled={full || draft.trim() === ''}
          className="min-h-11 rounded-md border border-input px-3 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add<span className="sr-only"> to {label}</span>
        </button>
      </div>
      {values.length > 0 && (
        <ul role="list" className="flex flex-wrap gap-1.5">
          {values.map((tag) => (
            <li key={tag} className="inline-flex items-center gap-1 rounded-full border bg-secondary py-0.5 pl-2.5 pr-1 text-sm">
              {tag}
              <button
                type="button"
                onClick={() => onChange(values.filter((value) => value !== tag))}
                aria-label={`Remove ${tag} from ${label}`}
                className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground pointer-coarse:size-9"
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
