'use client';

import { useRouter } from 'next/navigation';
import { useId, useMemo, useRef, useState } from 'react';
import { COLOR_VOCAB, type Department, type QuizAnswers } from '@stilindex/core';
import { callApi } from '@/lib/api';
import { ChoiceGroup } from '@/components/profile/ChoiceGroup';
import { TagInput } from '@/components/profile/TagInput';
import { commitQuiz } from '@/lib/onboarding';
import { StyleCard } from './StyleCard';
import { DEALBREAKER_PRESETS, STYLE_GROUPS, TOP_FIT_OPTIONS, TROUSER_FIT_OPTIONS } from './quizOptions';

const STEPS = ['Department', 'Style', 'Palette', 'Fits', 'Dealbreakers', 'Budget', 'Review'] as const;

const button = 'min-h-11 rounded-md px-4 text-sm font-semibold';
const secondary = `${button} border border-input hover:bg-secondary`;
const primary = `${button} bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60`;

interface StyleQuizProps {
  mode: 'onboarding' | 'new';
  seededDefaultId?: string;
  onDone?: () => void;
}

const PHRASE_OF = new Map(DEALBREAKER_PRESETS.map((preset) => [preset.label, preset.phrase]));

/** The first-run / new-profile style quiz: a few taps that fill and activate a profile. */
export function StyleQuiz({ mode, seededDefaultId, onDone }: StyleQuizProps) {
  const uid = useId();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [department, setDepartment] = useState<Department>('men');
  const [styleTags, setStyleTags] = useState<string[]>([]);
  const [palette, setPalette] = useState<string[]>([]);
  const [topFits, setTopFits] = useState<string[]>([]);
  const [trouserCuts, setTrouserCuts] = useState<string[]>([]);
  const [dealbreakers, setDealbreakers] = useState<string[]>([]);
  const [customExclusions, setCustomExclusions] = useState<string[]>([]);
  const [budgetMin, setBudgetMin] = useState('500');
  const [budgetMax, setBudgetMax] = useState('3000');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  // Synchronous guard: state updates are async, so a fast double-click could
  // otherwise fire a second create before `busy` re-renders the button.
  const inFlight = useRef(false);

  const answers: QuizAnswers = useMemo(
    () => ({
      department,
      styleTags,
      palette,
      topFits,
      trouserCuts,
      exclusions: [...dealbreakers.map((label) => PHRASE_OF.get(label) ?? label), ...customExclusions],
      budgetMinSEK: Number(budgetMin) || 0,
      budgetMaxSEK: Number(budgetMax) || 0,
      name: name.trim() || undefined,
    }),
    [department, styleTags, palette, topFits, trouserCuts, dealbreakers, customExclusions, budgetMin, budgetMax, name],
  );

  const skip = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    await callApi('POST', '/api/onboarding/skip');
    router.refresh();
  };

  const finish = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailure('');
    const result = await commitQuiz(answers, { seededDefaultId: mode === 'onboarding' ? seededDefaultId : undefined });
    if (!result.ok) {
      inFlight.current = false;
      setBusy(false);
      setFailure(result.message);
      return;
    }
    if (mode === 'onboarding') router.refresh();
    else onDone?.();
  };

  const last = step === STEPS.length - 1;

  return (
    <section aria-labelledby={`${uid}-title`} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id={`${uid}-title`} className="text-2xl font-semibold tracking-tight">
          Build your style
        </h2>
        <p className="text-sm text-muted-foreground">
          Step {step + 1} of {STEPS.length} · {STEPS[step]}. A few taps and your looks are yours.
        </p>
      </div>

      {step === 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium">Who are we shopping for?</legend>
          <div className="flex flex-wrap gap-2">
            {(['men', 'women', 'all'] as Department[]).map((value) => (
              <label
                key={value}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-input px-4 text-sm has-checked:border-primary has-checked:bg-primary/15 has-checked:text-primary"
              >
                <input type="radio" name={`${uid}-dept`} className="sr-only" checked={department === value} onChange={() => setDepartment(value)} />
                {value === 'all' ? 'All' : value === 'men' ? 'Men' : 'Women'}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-4">
          {STYLE_GROUPS.map((group) => (
            <ChoiceGroup
              key={group.label}
              legend={group.label}
              options={group.tags}
              values={styleTags.filter((tag) => group.tags.includes(tag))}
              onChange={(next) => setStyleTags([...styleTags.filter((tag) => !group.tags.includes(tag)), ...next])}
            />
          ))}
        </div>
      )}

      {step === 2 && (
        <ChoiceGroup legend="Colours you wear" options={COLOR_VOCAB} values={palette} onChange={setPalette} />
      )}

      {step === 3 && (
        <div className="flex flex-col gap-4">
          <ChoiceGroup legend="Top fit" options={TOP_FIT_OPTIONS} values={topFits} onChange={setTopFits} />
          <ChoiceGroup legend="Trouser cut" options={TROUSER_FIT_OPTIONS} values={trouserCuts} onChange={setTrouserCuts} />
        </div>
      )}

      {step === 4 && (
        <div className="flex flex-col gap-4">
          <ChoiceGroup
            legend="Things you never wear"
            options={DEALBREAKER_PRESETS.map((preset) => preset.label)}
            values={dealbreakers}
            onChange={setDealbreakers}
          />
          <TagInput
            label="Anything else to avoid"
            hint="One phrase each. They match product text."
            values={customExclusions}
            onChange={setCustomExclusions}
            placeholder="logo prints"
          />
        </div>
      )}

      {step === 5 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium">Outfit budget (kr)</legend>
          <p className="text-xs text-muted-foreground">Looks are suggested inside this range, for the whole outfit.</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm">
              Minimum
              <input inputMode="numeric" value={budgetMin} onChange={(event) => setBudgetMin(event.target.value)} className="price min-h-11 rounded-md border border-input bg-background px-3 text-base" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Maximum
              <input inputMode="numeric" value={budgetMax} onChange={(event) => setBudgetMax(event.target.value)} className="price min-h-11 rounded-md border border-input bg-background px-3 text-base" />
            </label>
          </div>
        </fieldset>
      )}

      {step === 6 && (
        <div className="flex flex-col gap-4">
          <StyleCard answers={answers} />
          <label className="flex flex-col gap-1 text-sm">
            Profile name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={answers.name ?? 'My style'}
              maxLength={60}
              className="min-h-11 rounded-md border border-input bg-background px-3 text-base"
            />
          </label>
        </div>
      )}

      {failure && (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          <span className="sr-only">Error: </span>
          {failure}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {step > 0 && (
          <button type="button" className={secondary} onClick={() => setStep(step - 1)} disabled={busy}>
            Back
          </button>
        )}
        {!last ? (
          <button type="button" className={primary} onClick={() => setStep(step + 1)}>
            Next
          </button>
        ) : (
          <button type="button" className={primary} disabled={busy} onClick={finish}>
            {busy ? 'Saving…' : 'Use this profile'}
          </button>
        )}
        {mode === 'onboarding' && (
          <button type="button" className={`${secondary} ml-auto`} onClick={skip} disabled={busy}>
            Skip for now
          </button>
        )}
        {mode === 'new' && onDone && (
          <button type="button" className={`${secondary} ml-auto`} onClick={onDone} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
    </section>
  );
}
