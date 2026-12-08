'use client';

import dynamic from 'next/dynamic';
import { useEffect, useId, useState, useSyncExternalStore, type ChangeEvent } from 'react';
import { CATEGORY_LABEL } from '@/lib/labels';
import { browserTryOnProvider } from '@/lib/tryon/browser-client';
import type { PlannedPiece } from '@/lib/tryon/eligibility';
import { DEFAULT_LOOK_ENDPOINT, LOOK_ENDPOINTS, MODEL_ENDPOINT } from '@/lib/tryon/endpoints';
import { checkPhoto, reencodePhoto } from '@/lib/tryon/images';
import { loadOwnedImage } from '@/lib/tryon/owned-image';
import { createRunGuard } from '@/lib/tryon/run-guard';
import { TryOnError, type ImageRef, type LookPieceInput } from '@/lib/tryon/provider';
import { ConsentNotice } from './ConsentNotice';
import { StepStatus, type StepState } from './StepStatus';
import { useFalKey } from './useFalKey';

const CONSENT_KEY = 'stilindex.tryon.consent';

// WebGL exists only in the browser, and the 3D code is large: it loads when the studio does, never on the server.
const Viewport = dynamic(() => import('./Viewport'), {
  ssr: false,
  loading: ({ error }) =>
    error ? (
      <p role="status" className="text-sm">
        The 3D viewer could not be loaded. Reload the page to try again.
      </p>
    ) : (
      <p className="text-sm text-muted-foreground">Loading the 3D viewer…</p>
    ),
});

interface PreparedPhoto {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
}

type Result<T> = { state: StepState; value: T | null };

const idle = <T,>(): Result<T> => ({ state: { kind: 'waiting' }, value: null });

const button =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-input px-4 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50';
const primary = `${button} border-primary text-primary font-semibold`;

const subscribeNever = () => () => {};

function readConsent(): boolean {
  try {
    return sessionStorage.getItem(CONSENT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeConsent(agreed: boolean): void {
  try {
    if (agreed) sessionStorage.setItem(CONSENT_KEY, '1');
    else sessionStorage.removeItem(CONSENT_KEY);
  } catch {
    // Not remembered; the box is asked again next time.
  }
}

const messageOf = (error: unknown): string =>
  error instanceof TryOnError || error instanceof Error ? error.message : 'Something went wrong.';

async function measure(blob: Blob): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(blob);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

interface StudioProps {
  title: string;
  pieces: PlannedPiece[];
}

/** The try-on studio: key, photo, model, consent, the dressed image, then an optional 3D model. */
export function Studio({ title, pieces }: StudioProps) {
  const uid = useId();
  const { state: keyState } = useFalKey();
  const hasKey = keyState === 'session' || keyState === 'unlocked';
  const provider = browserTryOnProvider();

  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [photoState, setPhotoState] = useState<StepState>({ kind: 'waiting' });
  const [endpoint, setEndpoint] = useState(DEFAULT_LOOK_ENDPOINT);
  // The agreement is remembered for the browser session; until the user changes it, the stored answer counts.
  const storedConsent = useSyncExternalStore(subscribeNever, readConsent, () => false);
  const [consentChoice, setAgreed] = useState<boolean | null>(null);
  const agreed = consentChoice ?? storedConsent;
  const [look, setLook] = useState<Result<string>>(idle);
  const [model, setModel] = useState<Result<string>>(idle);
  // One paid run at a time, whatever else changes on the page meanwhile.
  const [guard] = useState(createRunGuard);
  const running = useSyncExternalStore(guard.subscribe, guard.isRunning, () => false);

  useEffect(() => () => guard.cancel(), [guard]);
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.previewUrl);
  }, [photo]);

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || guard.isRunning()) return;
    const check = checkPhoto(file);
    if (!check.ok) {
      setPhotoState({ kind: 'failed', message: check.message });
      return;
    }
    setPhotoState({ kind: 'running', note: 'preparing the photo' });
    try {
      const blob = await reencodePhoto(file);
      const { width, height } = await measure(blob);
      setPhoto({ blob, previewUrl: URL.createObjectURL(blob), width, height });
      setPhotoState({ kind: 'done' });
      setLook(idle);
      setModel(idle);
    } catch (error) {
      setPhotoState({ kind: 'failed', message: messageOf(error) });
    }
  };

  const agree = (value: boolean) => {
    setAgreed(value);
    writeConsent(value);
  };

  const cancel = () => guard.cancel();

  const dress = async () => {
    if (!photo) return;
    const signal = guard.start();
    if (!signal) return;
    setModel(idle);
    setLook({ state: { kind: 'running', note: 'preparing the pieces' }, value: null });
    try {
      const inputs: LookPieceInput[] = [];
      for (const piece of pieces) {
        const image: ImageRef =
          piece.image.kind === 'product'
            ? { kind: 'url', url: piece.image.url }
            : await loadOwnedImage({ id: piece.image.id, title: piece.title }, { reencode: reencodePhoto });
        inputs.push({ image, category: piece.category, title: piece.title });
      }
      setLook({ state: { kind: 'running', note: 'fal.ai is dressing the photo' }, value: null });
      const { imageUrl } = await provider.dressFullLook({
        person: { kind: 'blob', blob: photo.blob, name: 'me.jpg' },
        pieces: inputs,
        endpoint,
        signal,
      });
      setLook({ state: { kind: 'done' }, value: imageUrl });
    } catch (error) {
      setLook({ state: { kind: 'failed', message: messageOf(error) }, value: null });
    } finally {
      guard.finish(signal);
    }
  };

  const buildModel = async () => {
    if (!look.value) return;
    const signal = guard.start();
    if (!signal) return;
    setModel({ state: { kind: 'running', note: 'fal.ai is building the model; this can take a minute or two' }, value: null });
    try {
      const { glbUrl } = await provider.toModel({ image: { kind: 'url', url: look.value }, signal });
      setModel({ state: { kind: 'done' }, value: glbUrl });
    } catch (error) {
      setModel({ state: { kind: 'failed', message: messageOf(error) }, value: null });
    } finally {
      guard.finish(signal);
    }
  };

  const lookCost = provider.estimateCostUSD('look', endpoint);
  const busy = running;
  const canDress = hasKey && photo !== null && agreed && !busy;

  return (
    <div className="flex flex-col gap-4">
      <StepStatus number={1} title="Your fal.ai key" state={hasKey ? { kind: 'done' } : { kind: 'waiting' }}>
        {!hasKey && (
          <p className="text-sm text-muted-foreground">
            {keyState === 'locked' ? 'Unlock your saved key' : 'Add your key'} with the <strong>Try-on key</strong> button at the top of the page.
          </p>
        )}
      </StepStatus>

      <StepStatus number={2} title="A full-body photo of you" state={photoState}>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-photo`} className="text-sm font-medium">
            Photo (JPEG, PNG or WebP)
          </label>
          <p id={`${uid}-photo-hint`} className="text-xs text-muted-foreground">
            Standing, head to feet, in plain light. It is resized and its location and camera details are removed before it leaves this browser.
          </p>
          <input
            id={`${uid}-photo`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-describedby={`${uid}-photo-hint`}
            onChange={choosePhoto}
            disabled={busy}
            className="min-h-11 w-full max-w-md rounded-md border border-input bg-background text-sm file:mr-3 file:min-h-11 file:border-0 file:bg-secondary file:px-3 file:text-foreground"
          />
        </div>
        {photo && (
          <p className="price text-xs text-muted-foreground">
            Prepared: {photo.width}×{photo.height} px, {Math.round(photo.blob.size / 1024)} kB
          </p>
        )}
      </StepStatus>

      <StepStatus number={3} title="Image model" state={{ kind: 'done' }}>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Image model</legend>
          {LOOK_ENDPOINTS.map((option) => (
            <label key={option.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="radio"
                name={`${uid}-endpoint`}
                value={option.id}
                checked={endpoint === option.id}
                onChange={() => setEndpoint(option.id)}
                className="size-5 accent-primary"
              />
              {option.label}
              <span className="price text-muted-foreground">${option.pricePerImageUSD.toFixed(2)} per image</span>
            </label>
          ))}
        </fieldset>
      </StepStatus>

      <StepStatus number={4} title="Before anything is sent" state={agreed ? { kind: 'done' } : { kind: 'waiting' }}>
        <ConsentNotice costUSD={lookCost} agreed={agreed} onAgree={agree} />
      </StepStatus>

      <StepStatus number={5} title={`Dress the look: ${title}`} state={look.state}>
        <ul role="list" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {pieces.map((piece) => (
            <li key={`${piece.category}-${piece.title}`}>
              {CATEGORY_LABEL[piece.category]}: <span className="text-foreground">{piece.title}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} onClick={() => void dress()} disabled={!canDress}>
            {look.state.kind === 'failed' ? 'Try again' : look.value ? 'Dress again' : 'Dress the look'}
            <span className="price ml-2 font-normal">${lookCost.toFixed(2)}</span>
          </button>
          {busy && (
            <button type="button" className={button} onClick={cancel} aria-describedby={`${uid}-stop-note`}>
              Stop
            </button>
          )}
        </div>
        {busy && (
          <p id={`${uid}-stop-note`} className="text-xs text-muted-foreground">
            Stopping asks fal.ai to cancel. A run it has already started may still be charged.
          </p>
        )}
        {!canDress && !busy && (
          <p className="text-xs text-muted-foreground">
            {!hasKey ? 'Needs your key.' : !photo ? 'Needs a photo.' : !agreed ? 'Needs your agreement above.' : ''}
          </p>
        )}
        {look.value && photo && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3 sm:max-w-2xl">
              <figure className="flex flex-col gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
                <img src={photo.previewUrl} alt="Your photo" className="aspect-[3/4] w-full rounded-md bg-tile object-contain" />
                <figcaption className="text-xs text-muted-foreground">Your photo</figcaption>
              </figure>
              <figure className="flex flex-col gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- the generated image stays on fal.ai's host */}
                <img src={look.value} alt={`You wearing ${title}`} className="aspect-[3/4] w-full rounded-md bg-tile object-contain" />
                <figcaption className="text-xs text-muted-foreground">Generated</figcaption>
              </figure>
            </div>
            <p className="text-xs text-muted-foreground">The image is generated, so fit, length and colour are an impression, not a measurement.</p>
            <a href={look.value} target="_blank" rel="noopener noreferrer" className={`${button} w-fit`}>
              Open the image <span aria-hidden="true">&nbsp;↗</span>
            </a>
          </div>
        )}
      </StepStatus>

      <StepStatus number={6} title="View in 3D (optional)" state={model.state}>
        <p className="text-sm text-muted-foreground">
          Turns the generated image into a 3D model with {MODEL_ENDPOINT.label}, as a separate step costing about{' '}
          <span className="price">${provider.estimateCostUSD('model').toFixed(2)}</span> on your fal.ai account.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} onClick={() => void buildModel()} disabled={!look.value || busy || !hasKey}>
            {model.state.kind === 'failed' ? 'Try again' : 'Build the 3D model'}
            <span className="price ml-2 font-normal">${provider.estimateCostUSD('model').toFixed(2)}</span>
          </button>
          {model.value && (
            <a href={model.value} target="_blank" rel="noopener noreferrer" className={button}>
              Download the 3D model <span aria-hidden="true">&nbsp;↗</span>
            </a>
          )}
        </div>
        <Viewport glbUrl={model.value} />
        <p className="text-xs text-muted-foreground">
          The 3D model is reconstructed from one generated image. The back is inferred and it is not a cloth simulation.
        </p>
      </StepStatus>
    </div>
  );
}
