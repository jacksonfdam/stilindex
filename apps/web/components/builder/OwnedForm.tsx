'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';
import { CATEGORIES, COLOR_VOCAB, FIT_VOCAB } from '@stilindex/core';
import { callApi } from '@/lib/api';
import { CATEGORY_LABEL, capitalise } from '@/lib/labels';

const control = 'min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base';

/** Adds a garment the user already owns: a name, where it goes, its colour and a photo. */
export function OwnedForm() {
  const uid = useId();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [status, setStatus] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get('title') ?? '').trim();
    const image = data.get('image');
    setStatus('');
    if (title === '') return setFailure('Name the garment, for example “Black boots”.');
    if (!(image instanceof File) || image.size === 0) return setFailure('Choose a photo of the garment.');

    setBusy(true);
    setFailure('');
    const result = await callApi('POST', '/api/owned', data);
    setBusy(false);
    if (!result.ok) return setFailure(result.message);

    form.current?.reset();
    setStatus(`${title} added.`);
    router.refresh();
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr]">
      <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
        <label htmlFor={`${uid}-title`} className="text-sm font-medium">
          Garment <span className="text-muted-foreground">(required)</span>
        </label>
        <input id={`${uid}-title`} name="title" type="text" required maxLength={60} autoComplete="off" className={control} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-category`} className="text-sm font-medium">
          Slot
        </label>
        <select id={`${uid}-category`} name="category" defaultValue="footwear" className={control}>
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABEL[category]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-color`} className="text-sm font-medium">
          Colour
        </label>
        <select id={`${uid}-color`} name="color" defaultValue="black" className={control}>
          {COLOR_VOCAB.map((colour) => (
            <option key={colour} value={colour}>
              {capitalise(colour)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-fit`} className="text-sm font-medium">
          Fit <span className="text-muted-foreground">(optional)</span>
        </label>
        <select id={`${uid}-fit`} name="fit" defaultValue="" className={control}>
          <option value="">Not set</option>
          {FIT_VOCAB.map((fit) => (
            <option key={fit} value={fit}>
              {capitalise(fit)}
            </option>
          ))}
        </select>
      </div>
      <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
        <label htmlFor={`${uid}-image`} className="text-sm font-medium">
          Photo <span className="text-muted-foreground">(required, JPEG, PNG or WebP, up to 8 MB)</span>
        </label>
        <input
          id={`${uid}-image`}
          name="image"
          type="file"
          required
          accept="image/jpeg,image/png,image/webp"
          className="min-h-11 w-full min-w-0 rounded-md border border-input bg-background text-sm file:mr-3 file:min-h-11 file:border-0 file:bg-secondary file:px-3 file:text-foreground"
        />
      </div>
      <div className="col-span-2 flex items-end sm:col-span-1">
        <button
          type="submit"
          aria-disabled={busy}
          className="min-h-11 w-full rounded-md border border-primary px-3 text-sm font-semibold text-primary hover:bg-primary/10 aria-disabled:opacity-60"
        >
          {busy ? 'Adding…' : 'Add owned item'}
        </button>
      </div>
      <div className="col-span-full">
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            <span aria-hidden="true">⚠ </span>
            <span className="sr-only">Error: </span>
            {failure}
          </p>
        )}
        <p role="status" aria-live="polite" className="text-sm text-primary">
          {status}
        </p>
      </div>
    </form>
  );
}
