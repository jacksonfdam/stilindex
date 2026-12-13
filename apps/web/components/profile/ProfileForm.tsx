'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { COLOR_VOCAB, EMPTY_BODY, FIT_VOCAB, STYLE_VOCAB, type BodyProfile, type StyleProfile } from '@stilindex/core';
import { callApi } from '@/lib/api';
import { profileToValues, validateProfile, type ProfileField, type ProfileFormValues } from '@/lib/profile-form';
import { bodyToValues, validateBody, type BodyField, type BodyFormValues } from '@/lib/body-form';
import { ChoiceGroup } from './ChoiceGroup';
import { TagInput } from './TagInput';

type Errors = Partial<Record<ProfileField, string>>;
type BodyErrors = Partial<Record<BodyField, string>>;

/** Text fields in the order they appear, used to focus the first one at fault. */
const TEXT_FIELDS = ['name', 'budgetMinSEK', 'budgetMaxSEK'] as const;
type TextField = (typeof TEXT_FIELDS)[number];

/** Body fields in the order they appear. */
const BODY_FIELDS = ['age', 'heightCm', 'weightKg', 'proportions'] as const;

const LABELS: Record<TextField, string> = {
  name: 'Profile name',
  budgetMinSEK: 'Minimum (kr)',
  budgetMaxSEK: 'Maximum (kr)',
};

const BODY_LABELS: Record<BodyField, string> = {
  age: 'Age',
  heightCm: 'Height (cm)',
  weightKg: 'Weight (kg)',
  proportions: 'Body proportions',
};

const inputClass =
  'min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base aria-invalid:border-destructive';

/**
 * Edits one style profile. The "About you" block edits the shared body, which
 * is one per machine and the same for every profile; saving writes both.
 */
export function ProfileForm({ profile }: { profile: StyleProfile }) {
  const uid = useId();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<ProfileFormValues>(() => profileToValues(profile));
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<ReadonlySet<ProfileField>>(new Set());
  const [body, setBody] = useState<BodyFormValues>(() => bodyToValues(EMPTY_BODY));
  const [bodyErrors, setBodyErrors] = useState<BodyErrors>({});
  const [bodyTouched, setBodyTouched] = useState<ReadonlySet<BodyField>>(new Set());
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [failure, setFailure] = useState('');

  // The shared body is loaded once; it does not depend on the active profile.
  useEffect(() => {
    let live = true;
    callApi<BodyProfile>('GET', '/api/body').then((result) => {
      if (live && result.ok) setBody(bodyToValues(result.data));
    });
    return () => {
      live = false;
    };
  }, []);

  const idOf = (field: TextField | BodyField) => `${uid}-${field}`;
  const shown = (field: ProfileField): string | undefined => (touched.has(field) ? errors[field] : undefined);
  const bodyShown = (field: BodyField): string | undefined => (bodyTouched.has(field) ? bodyErrors[field] : undefined);

  const check = (next: ProfileFormValues): Errors => {
    const result = validateProfile(next);
    return result.ok ? {} : result.errors;
  };
  const bodyCheck = (next: BodyFormValues): BodyErrors => {
    const result = validateBody(next);
    return result.ok ? {} : result.errors;
  };

  const set = <K extends ProfileField>(field: K, value: ProfileFormValues[K]) => {
    const next = { ...values, [field]: value };
    setValues(next);
    // Typing never raises a new error; it only clears one that is already showing.
    if (errors[field]) setErrors(check(next));
    setStatus('');
    setFailure('');
  };

  const setBodyField = (field: BodyField, value: string) => {
    const next = { ...body, [field]: value };
    setBody(next);
    if (bodyErrors[field]) setBodyErrors(bodyCheck(next));
    setStatus('');
    setFailure('');
  };

  const blur = (field: ProfileField) => {
    setTouched((previous) => new Set(previous).add(field));
    setErrors(check(values));
  };
  const bodyBlur = (field: BodyField) => {
    setBodyTouched((previous) => new Set(previous).add(field));
    setBodyErrors(bodyCheck(body));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = validateProfile(values);
    const bodyResult = validateBody(body);
    if (!result.ok || !bodyResult.ok) {
      if (!result.ok) {
        setErrors(result.errors);
        setTouched(new Set(Object.keys(values) as ProfileField[]));
      }
      if (!bodyResult.ok) {
        setBodyErrors(bodyResult.errors);
        setBodyTouched(new Set(BODY_FIELDS));
      }
      const firstProfile = TEXT_FIELDS.find((field) => !result.ok && result.errors[field]);
      const firstBody = BODY_FIELDS.find((field) => !bodyResult.ok && bodyResult.errors[field]);
      const focusId = firstProfile ? idOf(firstProfile) : firstBody ? idOf(firstBody) : undefined;
      if (focusId) {
        form.current?.querySelector<HTMLElement>(`#${CSS.escape(focusId)}`)?.focus();
        const label = firstProfile ? LABELS[firstProfile] : firstBody ? BODY_LABELS[firstBody] : '';
        const message = firstProfile
          ? !result.ok && result.errors[firstProfile]
          : firstBody && !bodyResult.ok
            ? bodyResult.errors[firstBody]
            : '';
        setStatus(`${label}: ${message}`);
      }
      return;
    }

    setSaving(true);
    setFailure('');
    const saved = await callApi('PUT', `/api/profiles/${encodeURIComponent(profile.id)}`, result.data);
    if (!saved.ok) {
      setSaving(false);
      setFailure(saved.message);
      return;
    }
    const savedBody = await callApi('PUT', '/api/body', bodyResult.data);
    setSaving(false);
    if (!savedBody.ok) {
      setFailure(savedBody.message);
      return;
    }
    setStatus('Profile saved. Looks updated.');
    router.refresh();
  };

  const field = (
    field: TextField | BodyField,
    current: string,
    error: string | undefined,
    onChange: (value: string) => void,
    onBlur: () => void,
    label: string,
    options: { hint?: string; numeric?: boolean; required?: boolean } = {},
  ) => {
    const hintId = options.hint ? `${idOf(field)}-hint` : undefined;
    const errorId = error ? `${idOf(field)}-error` : undefined;
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={idOf(field)} className="text-sm font-medium">
          {label}
          {options.required && <span className="text-muted-foreground"> (required)</span>}
        </label>
        {options.hint && (
          <p id={hintId} className="text-xs text-muted-foreground">
            {options.hint}
          </p>
        )}
        <input
          id={idOf(field)}
          name={field}
          type="text"
          inputMode={options.numeric ? 'numeric' : undefined}
          autoComplete="off"
          required={options.required}
          value={current}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          className={`${inputClass} ${options.numeric ? 'price' : ''}`}
        />
        {error && (
          <p id={errorId} className="text-sm text-destructive">
            <span aria-hidden="true">⚠ </span>
            <span className="sr-only">Error: </span>
            {error}
          </p>
        )}
      </div>
    );
  };

  const textField = (name: TextField, options: { numeric?: boolean; required?: boolean } = {}) =>
    field(name, values[name], shown(name), (value) => set(name, value), () => blur(name), LABELS[name], options);

  const bodyField = (name: BodyField, options: { hint?: string; numeric?: boolean } = {}) =>
    field(name, body[name], bodyShown(name), (value) => setBodyField(name, value), () => bodyBlur(name), BODY_LABELS[name], options);

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-5">
      {textField('name', { required: true })}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-department`} className="text-sm font-medium">
          Department
        </label>
        <select
          id={`${uid}-department`}
          name="department"
          value={values.department}
          onChange={(event) => set('department', event.target.value)}
          className={inputClass}
        >
          <option value="men">Men</option>
          <option value="women">Women</option>
          <option value="all">All</option>
        </select>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="text-sm font-semibold">Outfit budget</legend>
        <p className="text-xs text-muted-foreground">Looks are suggested inside this range, for the whole outfit.</p>
        <div className="grid grid-cols-2 gap-3">
          {textField('budgetMinSEK', { numeric: true, required: true })}
          {textField('budgetMaxSEK', { numeric: true, required: true })}
        </div>
      </fieldset>

      <ChoiceGroup legend="Trouser cut" options={FIT_VOCAB} values={values.trouserCuts} onChange={(next) => set('trouserCuts', next)} />
      <ChoiceGroup legend="Top fit" options={FIT_VOCAB} values={values.topFits} onChange={(next) => set('topFits', next)} />
      <ChoiceGroup legend="Palette" options={COLOR_VOCAB} values={values.palette} onChange={(next) => set('palette', next)} />
      <ChoiceGroup legend="Style" options={STYLE_VOCAB} values={values.styleTags.filter((tag) => STYLE_VOCAB.includes(tag))} onChange={(next) => set('styleTags', [...next, ...values.styleTags.filter((tag) => !STYLE_VOCAB.includes(tag))])} />
      <TagInput
        label="More style words"
        hint="Your own words. They only count when a product is tagged with them."
        values={values.styleTags.filter((tag) => !STYLE_VOCAB.includes(tag))}
        onChange={(next) => set('styleTags', [...values.styleTags.filter((tag) => STYLE_VOCAB.includes(tag)), ...next])}
      />
      <TagInput
        label="Exclusions"
        hint="One phrase each, for example “skinny jeans”. Exclusions match product text. They cannot see the garment."
        values={values.exclusions}
        onChange={(next) => set('exclusions', next)}
        placeholder="band tees"
      />

      <details className="rounded-md border p-3">
        <summary className="cursor-pointer text-sm font-semibold">About you (optional)</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            Shared across all your profiles and kept on this machine. Not used to rank looks yet.
          </p>
          <div className="grid grid-cols-3 gap-3">
            {bodyField('age', { numeric: true })}
            {bodyField('heightCm', { numeric: true })}
            {bodyField('weightKg', { numeric: true })}
          </div>
          {bodyField('proportions', { hint: 'For example “long legs, broad shoulders”.' })}
        </div>
      </details>

      <div className="flex flex-col gap-2">
        <button
          type="submit"
          aria-disabled={saving}
          className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 aria-disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save profile'}
        </button>
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            <span aria-hidden="true">⚠ </span>
            <span className="sr-only">Error: </span>
            {failure}
          </p>
        )}
        <p role="status" aria-live="polite" className="min-h-5 text-sm text-primary">
          {status}
        </p>
      </div>
    </form>
  );
}
