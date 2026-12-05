'use client';

import { capitalise } from '@/lib/labels';

interface ChoiceGroupProps {
  legend: string;
  hint?: string;
  options: readonly string[];
  values: string[];
  onChange: (values: string[]) => void;
}

/** Pick any number of options from a fixed list. Each option is a real checkbox drawn as a chip. */
export function ChoiceGroup({ legend, hint, options, values, onChange }: ChoiceGroupProps) {
  const toggle = (option: string, checked: boolean) =>
    onChange(checked ? [...values, option] : values.filter((value) => value !== option));

  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="text-sm font-medium">{legend}</legend>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const checked = values.includes(option);
          return (
            <label
              key={option}
              className="inline-flex min-h-8 cursor-pointer items-center rounded-full border border-input px-3 text-sm has-checked:border-primary has-checked:bg-primary/15 has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring pointer-coarse:min-h-11"
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={(event) => toggle(option, event.target.checked)}
              />
              <span aria-hidden="true" className="mr-1 w-3 text-center">
                {checked ? '✓' : ''}
              </span>
              {capitalise(option)}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
