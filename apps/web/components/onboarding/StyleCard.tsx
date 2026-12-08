'use client';

import type { QuizAnswers } from '@stilindex/core';
import { capitalise } from '@/lib/labels';
import { COLOR_OPTIONS } from './quizOptions';

const HEX = new Map(COLOR_OPTIONS.map((option) => [option.tag, option.hex]));

function direction(styleTags: string[]): string {
  if (styleTags.length === 0) return 'Your style, your call';
  return styleTags.slice(0, 3).map(capitalise).join(' · ');
}

/** A compact summary of the quiz answers, styled as a style card. */
export function StyleCard({ answers }: { answers: QuizAnswers }) {
  const fits = [...answers.topFits, ...answers.trouserCuts];
  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-card p-5">
      <div>
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Your style direction</p>
        <p className="text-lg font-semibold">{direction(answers.styleTags)}</p>
      </div>

      {answers.palette.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Palette</p>
          <ul role="list" className="flex flex-wrap gap-2">
            {answers.palette.map((tag) => (
              <li key={tag} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full border border-border"
                  style={{ backgroundColor: HEX.get(tag) ?? '#888' }}
                />
                {capitalise(tag)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {fits.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Recommended fits</p>
          <p className="text-sm">{fits.map(capitalise).join(', ')}</p>
        </div>
      )}
    </div>
  );
}
