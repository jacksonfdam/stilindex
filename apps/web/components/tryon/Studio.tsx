'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useId, useState, useSyncExternalStore, type ChangeEvent } from 'react';
import { formatSEK } from '@stilindex/core';
import { CATEGORY_LABEL } from '@/lib/labels';
import type { Local3dStatus } from '@/lib/local-3d/status';
import type { LocalStatus } from '@/lib/local-tryon/status';
import { browserLocalProvider, browserTryOnProvider } from '@/lib/tryon/browser-client';
import type { PlannedPiece } from '@/lib/tryon/eligibility';
import { DEFAULT_LOOK_ENDPOINT, LOCAL_LOOK_ENDPOINT, LOCAL_MODEL_ENDPOINT, LOOK_ENDPOINTS, MODEL_ENDPOINT } from '@/lib/tryon/endpoints';
import { checkPhoto, reencodePhoto } from '@/lib/tryon/images';
import { loadOwnedImage } from '@/lib/tryon/owned-image';
import { TryOnError, type ImageRef, type LookPieceInput } from '@/lib/tryon/provider';
import { createRunGuard } from '@/lib/tryon/run-guard';
import { loadLastPhoto, saveLastPhoto, type SavedPhoto } from '@/lib/tryon/saved-photo';
import { consentStorageKey, stepRules } from '@/lib/tryon/studio-rules';
import { ConsentNotice } from './ConsentNotice';
import { type StepState } from './StepStatus';
import { useFalKey } from './useFalKey';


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
const primarySolid =
  'inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50';
const card = 'rounded-xl border bg-card p-5';
const stepDot = 'flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary';

/** The running note or failure for a step, shown inline without the old numbered chrome. */
function StatusLine({ state }: { state: StepState }) {
  if (state.kind === 'running') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        <span aria-hidden="true">⏳ </span>
        {state.note}
      </p>
    );
  }
  if (state.kind === 'failed') {
    return (
      <p role="alert" className="text-sm text-destructive">
        <span aria-hidden="true">⚠ </span>
        <span className="sr-only">Error: </span>
        {state.message}
      </p>
    );
  }
  return null;
}

const subscribeNever = () => () => {};

function readConsent(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeConsent(key: string, agreed: boolean): void {
  try {
    if (agreed) sessionStorage.setItem(key, '1');
    else sessionStorage.removeItem(key);
  } catch {
    // Not remembered; the box is asked again next time.
  }
}

const messageOf = (error: unknown): string =>
  error instanceof TryOnError || error instanceof Error ? error.message : 'Something went wrong.';

/** Asks this app whether try-on can run on this computer. A failure counts as no. */
async function readLocalStatus(): Promise<LocalStatus> {
  try {
    const response = await fetch('/api/tryon/local/status');
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as LocalStatus;
  } catch {
    return { usable: false, code: 'broken', message: 'Local try-on status could not be read.' };
  }
}

/** Asks this app whether a 3D model can be built on this computer. A failure counts as no. */
async function readLocal3dStatus(): Promise<Local3dStatus> {
  try {
    const response = await fetch('/api/tryon/local/model/status');
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as Local3dStatus;
  } catch {
    return { usable: false, code: 'offline', message: 'Local 3D status could not be read.' };
  }
}

async function measure(blob: Blob): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(blob);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

interface StudioProps {
  title: string;
  pieces: PlannedPiece[];
  totalSEK: number;
  pieceIds: string[];
}

/** The try-on studio: key, photo, model, consent, the dressed image, then an optional 3D model. */
export function Studio({ title, pieces, totalSEK, pieceIds }: StudioProps) {
  const uid = useId();
  const [view, setView] = useState<'2d' | '3d'>('2d');
  const { state: keyState } = useFalKey();
  const hasKey = keyState === 'session' || keyState === 'unlocked';
  const provider = browserTryOnProvider();
  const localProvider = browserLocalProvider();
  const [local3d, setLocal3d] = useState<Local3dStatus | null>(null);

  const [local, setLocal] = useState<LocalStatus | null>(null);
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [photoState, setPhotoState] = useState<StepState>({ kind: 'waiting' });
  // A photo kept from a previous visit, offered for reuse until one is chosen this time.
  const [saved, setSaved] = useState<{ photo: SavedPhoto; previewUrl: string } | null>(null);
  // Until the user picks a model, the one on this computer is chosen whenever it can run.
  const [chosenEndpoint, setEndpoint] = useState<string | null>(null);
  const endpoint = chosenEndpoint ?? (local?.usable ? LOCAL_LOOK_ENDPOINT : DEFAULT_LOOK_ENDPOINT);
  // Until the user picks a 3D engine, the one on this computer is chosen whenever it can run.
  const [chosenModelEndpoint, setModelEndpoint] = useState<string | null>(null);
  const modelEndpoint = chosenModelEndpoint ?? (local3d?.usable ? LOCAL_MODEL_ENDPOINT : MODEL_ENDPOINT.id);
  const modelIsLocal = modelEndpoint === LOCAL_MODEL_ENDPOINT;
  // The agreement is given per kind of model, because the two promise different things ("stays on this
  // computer" against "sent to fal.ai"), and remembered for the browser session; until the user changes
  // it, the stored answer counts.
  const consentKey = consentStorageKey(endpoint === LOCAL_LOOK_ENDPOINT);
  const storedConsent = useSyncExternalStore(subscribeNever, () => readConsent(consentKey), () => false);
  const [consentChoices, setConsentChoices] = useState<Record<string, boolean>>({});
  const agreed = consentChoices[consentKey] ?? storedConsent;
  const [look, setLook] = useState<Result<string>>(idle);
  // Whether the dressed image was made on this computer: it then has to be uploaded for the 3D step.
  const [lookIsLocal, setLookIsLocal] = useState(false);
  const [model, setModel] = useState<Result<string>>(idle);
  // The garment-only 3D build for one piece: its id, and the state/glb of that build.
  const [piece3d, setPiece3d] = useState<{ id: string; result: Result<string> } | null>(null);
  // One run at a time, whatever else changes on the page meanwhile.
  const [guard] = useState(createRunGuard);
  const running = useSyncExternalStore(guard.subscribe, guard.isRunning, () => false);

  useEffect(() => () => guard.cancel(), [guard]);
  useEffect(() => {
    let live = true;
    void readLocalStatus().then((status) => {
      if (live) setLocal(status);
    });
    void loadLastPhoto().then((last) => {
      if (live && last) setSaved({ photo: last, previewUrl: URL.createObjectURL(last.blob) });
    });
    void readLocal3dStatus().then((status) => {
      if (live) setLocal3d(status);
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.previewUrl);
    },
    [photo],
  );
  useEffect(
    () => () => {
      if (saved) URL.revokeObjectURL(saved.previewUrl);
    },
    [saved],
  );

  const takePhoto = (blob: Blob, width: number, height: number) => {
    setPhoto({ blob, previewUrl: URL.createObjectURL(blob), width, height });
    setPhotoState({ kind: 'done' });
    setLook(idle);
    setModel(idle);
  };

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
      takePhoto(blob, width, height);
      void saveLastPhoto({ blob, width, height });
    } catch (error) {
      setPhotoState({ kind: 'failed', message: messageOf(error) });
    }
  };

  const useSavedPhoto = () => {
    if (!saved || guard.isRunning()) return;
    takePhoto(saved.photo.blob, saved.photo.width, saved.photo.height);
  };

  const agree = (value: boolean) => {
    setConsentChoices((choices) => ({ ...choices, [consentKey]: value }));
    writeConsent(consentKey, value);
  };

  const cancel = () => guard.cancel();

  const dress = async () => {
    if (!photo) return;
    const signal = guard.start();
    if (!signal) return;
    setModel(idle);
    setLook({ state: { kind: 'running', note: 'preparing the pieces' }, value: null });
    const runLocally = endpoint === LOCAL_LOOK_ENDPOINT;
    try {
      if (runLocally) {
        setLook({ state: { kind: 'running', note: 'dressing the photo on this computer; this takes a few minutes' }, value: null });
        const { imageUrl } = await localProvider.dressFromPlan({
          person: photo.blob,
          pieces,
          signal,
          onNote: (note) => setLook({ state: { kind: 'running', note }, value: null }),
        });
        setLookIsLocal(true);
        setLook({ state: { kind: 'done' }, value: imageUrl });
        return;
      }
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
      setLookIsLocal(false);
      setLook({ state: { kind: 'done' }, value: imageUrl });
    } catch (error) {
      // A local failure is shown as it is: the photo is never sent to fal.ai instead.
      setLook({ state: { kind: 'failed', message: messageOf(error) }, value: null });
    } finally {
      guard.finish(signal);
    }
  };

  const buildModel = async () => {
    if (!look.value) return;
    const signal = guard.start();
    if (!signal) return;
    try {
      if (modelIsLocal) {
        setModel({ state: { kind: 'running', note: 'building the 3D model on this computer; this takes a minute or two' }, value: null });
        // The look URL is passed as is; the server fetches its bytes, so a local failure stays local.
        const { glbUrl } = await localProvider.buildModelFromLook({
          imageUrl: look.value,
          signal,
          onNote: (note) => setModel({ state: { kind: 'running', note }, value: null }),
        });
        setModel({ state: { kind: 'done' }, value: glbUrl });
        return;
      }
      setModel({ state: { kind: 'running', note: 'fal.ai is building the model; this can take a minute or two' }, value: null });
      // An image made on this computer is not reachable from fal.ai, so it is uploaded first.
      const image: ImageRef = lookIsLocal
        ? { kind: 'blob', blob: await (await fetch(look.value)).blob(), name: 'look.png' }
        : { kind: 'url', url: look.value };
      const { glbUrl } = await provider.toModel({ image, signal });
      setModel({ state: { kind: 'done' }, value: glbUrl });
    } catch (error) {
      setModel({ state: { kind: 'failed', message: messageOf(error) }, value: null });
    } finally {
      guard.finish(signal);
    }
  };

  const buildPiece = async (pieceId: string) => {
    const signal = guard.start();
    if (!signal) return;
    setPiece3d({ id: pieceId, result: { state: { kind: 'running', note: 'isolating the garment and building it on this computer' }, value: null } });
    try {
      const { glbUrl } = await localProvider.buildModelFromPiece({
        pieceId,
        signal,
        onNote: (note) => setPiece3d({ id: pieceId, result: { state: { kind: 'running', note }, value: null } }),
      });
      setPiece3d({ id: pieceId, result: { state: { kind: 'done' }, value: glbUrl } });
    } catch (error) {
      setPiece3d({ id: pieceId, result: { state: { kind: 'failed', message: messageOf(error) }, value: null } });
    } finally {
      guard.finish(signal);
    }
  };

  const busy = running;
  const rules = stepRules({ endpoint, local, hasKey, agreed, hasPhoto: photo !== null, busy, pieceCount: pieces.length });
  const lookCost = rules.isLocal ? 0 : provider.estimateCostUSD('look', endpoint);
  const canDress = rules.canDress;
  const offerSaved = saved !== null && photo === null;

  const modelCost = provider.estimateCostUSD('model');

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_28rem]">
      {/* Controls */}
      <div className="flex flex-col gap-4">
        {/* 1 · Photo */}
        <section className={`${card} flex flex-col gap-3`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <span className={stepDot}>1</span> Your full-body photo
            </h2>
            {photo ? (
              <span className="inline-flex items-center rounded-full border border-primary/60 px-2.5 py-0.5 text-xs font-medium text-primary">
                Ready · EXIF stripped
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Waiting</span>
            )}
          </div>
          <p id={`${uid}-photo-hint`} className="text-xs text-muted-foreground">
            Standing, head to feet, in plain light. Location and camera metadata are removed automatically before it leaves this browser.
          </p>
          {offerSaved && saved && (
            <div className="flex items-center gap-3 rounded-md border border-input p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
              <img src={saved.previewUrl} alt="Your saved photo" className="aspect-[3/4] w-16 rounded bg-tile object-contain" />
              <div className="flex flex-col gap-1">
                <p className="text-sm">Use the photo you added last time?</p>
                <button type="button" className={`${primary} w-fit`} onClick={useSavedPhoto} disabled={busy}>
                  Use your saved photo
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor={`${uid}-photo`}
              className={`${button} cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}
            >
              <span aria-hidden="true" className="mr-2">📷</span>
              {photo ? 'Choose another photo' : 'Choose photo'} (JPEG, PNG, WebP)
            </label>
            <input
              id={`${uid}-photo`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby={`${uid}-photo-hint`}
              onChange={choosePhoto}
              disabled={busy}
              className="sr-only"
            />
          </div>
          {photo && (
            <p className="price text-xs text-muted-foreground">
              Prepared: {photo.width}×{photo.height} px, {Math.round(photo.blob.size / 1024)} kB
            </p>
          )}
          <StatusLine state={photoState} />
        </section>

        {/* 2 · Model */}
        <section className={`${card} flex flex-col gap-3`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <span className={stepDot}>2</span> Choose rendering model
            </h2>
            <span className={`text-xs font-medium ${rules.isLocal ? 'text-primary' : 'text-muted-foreground'}`}>
              {rules.isLocal ? 'Local mode active' : 'Cloud model active'}
            </span>
          </div>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">Rendering model</legend>
            {local?.usable && (
              <label
                className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-sm ${
                  endpoint === LOCAL_LOOK_ENDPOINT ? 'border-primary bg-primary/5' : 'border-input'
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <input
                    type="radio"
                    name={`${uid}-endpoint`}
                    value={LOCAL_LOOK_ENDPOINT}
                    checked={endpoint === LOCAL_LOOK_ENDPOINT}
                    onChange={() => setEndpoint(LOCAL_LOOK_ENDPOINT)}
                    className="size-4 accent-primary"
                  />
                  On this computer
                </span>
                <span className="price pl-6 text-xs text-primary">
                  Free · Private · ~a few min{local.untested ? ' · untested machine' : ''}
                </span>
              </label>
            )}
            {LOOK_ENDPOINTS.map((option) => (
              <label
                key={option.id}
                className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-sm ${
                  endpoint === option.id ? 'border-primary bg-primary/5' : 'border-input'
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <input
                    type="radio"
                    name={`${uid}-endpoint`}
                    value={option.id}
                    checked={endpoint === option.id}
                    onChange={() => setEndpoint(option.id)}
                    className="size-4 accent-primary"
                  />
                  {option.label}
                </span>
                <span className="price pl-6 text-xs text-muted-foreground">${option.pricePerImageUSD.toFixed(2)} / image</span>
              </label>
            ))}
          </fieldset>
          {rules.fullLookWarning && (
            <p className="text-xs text-muted-foreground">
              On this computer, looks of four or more pieces often come out with only one or two of them applied. A fal.ai model may do better.
            </p>
          )}
          {local && !local.usable && (
            <p className="text-xs text-muted-foreground">
              {local.code === 'unsupported' ? `Local try-on is not available on this computer: ${local.message}` : local.message}
            </p>
          )}
          <div className="flex flex-col gap-1">
            <p className="text-xs text-muted-foreground">fal.ai key (only needed for cloud models)</p>
            <div className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-input px-3 text-sm">
              <span className="price text-muted-foreground">
                <span aria-hidden="true" className="mr-2">🔑</span>
                {hasKey ? 'Key added for this session' : 'fal_key_••••••••••'}
              </span>
              {!hasKey && rules.needsKey && (
                <span className="text-xs text-muted-foreground">
                  {keyState === 'locked' ? 'Unlock' : 'Add'} with the <strong>Try-on key</strong> button above
                </span>
              )}
              {hasKey && <span className="text-xs text-primary">✓</span>}
            </div>
          </div>
          <ConsentNotice mode={rules.isLocal ? 'local' : 'fal'} costUSD={lookCost} agreed={agreed} onAgree={agree} />
        </section>

        {/* 3 · Dress */}
        <section className={`${card} flex flex-col gap-3`}>
          <h2 className="text-base font-semibold">
            Dress: {title} <span className="font-normal text-muted-foreground">({pieces.length} pieces)</span>
          </h2>
          <ul role="list" className="flex flex-col gap-1 text-sm text-muted-foreground">
            {pieces.map((piece) => (
              <li key={`${piece.category}-${piece.title}`} className="flex items-center gap-2">
                <span>
                  {CATEGORY_LABEL[piece.category]}: <span className="text-foreground">{piece.title}</span>
                </span>
                {local3d?.usable && piece.image.kind === 'product' && (
                  <button
                    type="button"
                    className={`${button} px-2 py-0.5 text-xs`}
                    onClick={() => void buildPiece((piece.image as { kind: 'product'; id: string }).id)}
                    disabled={busy}
                    title="Build a 3D model of this garment alone, on this computer"
                  >
                    3D <span className="price ml-1 font-normal">Free</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
          {piece3d && (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted-foreground">
                {piece3d.result.state.kind === 'running'
                  ? piece3d.result.state.note
                  : piece3d.result.state.kind === 'failed'
                    ? piece3d.result.state.message
                    : 'Garment 3D — the person is removed and the garment alone is reconstructed, in one solid colour. Drag to turn it.'}
              </p>
              <Viewport glbUrl={piece3d.result.value} />
              {piece3d.result.value && (
                <a href={piece3d.result.value} target="_blank" rel="noopener noreferrer" className={`${button} w-fit`}>
                  Download the garment model <span aria-hidden="true">&nbsp;↗</span>
                </a>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primarySolid} onClick={() => void dress()} disabled={!canDress}>
              <span aria-hidden="true" className="mr-2">✨</span>
              {look.state.kind === 'failed' ? 'Try again' : look.value ? 'Dress again' : 'Dress this look'}
              <span className="price ml-2 font-normal">{rules.costLabel}</span>
            </button>
            {busy && (
              <button type="button" className={button} onClick={cancel} aria-describedby={`${uid}-stop-note`}>
                Stop
              </button>
            )}
          </div>
          {busy && (
            <p id={`${uid}-stop-note`} className="text-xs text-muted-foreground">
              {(model.state.kind === 'running' ? modelIsLocal : rules.isLocal)
                ? 'Stopping ends the run on this computer.'
                : 'Stopping asks fal.ai to cancel. A run it has already started may still be charged.'}
            </p>
          )}
          {!canDress && !busy && rules.missing && <p className="text-xs text-muted-foreground">{rules.missing}</p>}
        </section>
      </div>

      {/* Preview */}
      <aside className={`${card} flex h-fit flex-col gap-4 lg:sticky lg:top-4`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="display text-xl">Preview</h2>
          <div className="flex rounded-md border border-input p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setView('2d')}
              className={`min-h-8 rounded px-2.5 font-medium ${view === '2d' ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}
            >
              2D Photo
            </button>
            <button
              type="button"
              onClick={() => setView('3d')}
              className={`price min-h-8 rounded px-2.5 ${view === '3d' ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}
            >
              3D {modelIsLocal ? '(Free)' : `($${modelCost.toFixed(2)})`}
            </button>
          </div>
        </div>

        {view === '2d' ? (
          <div className="flex flex-col gap-3">
            <div className="aspect-[4/5] w-full overflow-hidden rounded-lg bg-tile">
              {look.value ? (
                // eslint-disable-next-line @next/next/no-img-element -- the generated image is a local or fal.ai URL
                <img src={look.value} alt={`You wearing ${title}`} className="size-full object-contain" />
              ) : photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- a local object URL
                <img src={photo.previewUrl} alt="Your photo" className="size-full object-contain opacity-60" />
              ) : (
                <div className="flex size-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
                  Add a photo and dress the look to see it here.
                </div>
              )}
            </div>
            <StatusLine state={look.state} />
            {look.value && (
              <>
                <p className="text-xs text-muted-foreground">
                  The image is generated, so fit, length and colour are an impression, not a measurement.
                </p>
                <a href={look.value} target="_blank" rel="noopener noreferrer" className={`${button} w-fit`}>
                  Open the image <span aria-hidden="true">&nbsp;↗</span>
                </a>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <Viewport glbUrl={model.value} />
            {local3d?.usable && (
              <fieldset className="flex flex-wrap gap-4 text-sm">
                <legend className="sr-only">3D engine</legend>
                <label className="flex items-center gap-2">
                  <input type="radio" name="model-engine" checked={modelIsLocal} onChange={() => setModelEndpoint(LOCAL_MODEL_ENDPOINT)} />
                  On this computer <span className="price">Free</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="model-engine" checked={!modelIsLocal} onChange={() => setModelEndpoint(MODEL_ENDPOINT.id)} />
                  {MODEL_ENDPOINT.label} <span className="price">${modelCost.toFixed(2)}</span>
                </label>
              </fieldset>
            )}
            <p className="text-xs text-muted-foreground">
              {modelIsLocal ? (
                <>Turns the generated image into a 3D model on this computer, for free. It can take a few minutes.</>
              ) : (
                <>
                  Turns the generated image into a 3D model with {MODEL_ENDPOINT.label}, costing about{' '}
                  <span className="price">${modelCost.toFixed(2)}</span> on your fal.ai account.
                  {lookIsLocal && look.value && ' The generated image, which shows you, is uploaded to fal.ai to build the model.'}
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primary}
                onClick={() => void buildModel()}
                disabled={modelIsLocal ? !look.value || busy : !look.value || busy || !hasKey}
              >
                {model.state.kind === 'failed' ? 'Try again' : 'Build the 3D model'}
                <span className="price ml-2 font-normal">{modelIsLocal ? 'Free' : `$${modelCost.toFixed(2)}`}</span>
              </button>
              {model.value && (
                <a href={model.value} target="_blank" rel="noopener noreferrer" className={button}>
                  Download <span aria-hidden="true">&nbsp;↗</span>
                </a>
              )}
            </div>
            {!hasKey && !modelIsLocal && <p className="text-xs text-muted-foreground">The fal.ai 3D step needs your key.</p>}
            <StatusLine state={model.state} />
            <p className="text-xs text-muted-foreground">
              The 3D model is reconstructed from one generated image. The back is inferred and it is not a cloth simulation.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <p className="text-sm text-muted-foreground">
            Total outfit cost: <span className="price font-semibold text-foreground">{formatSEK(totalSEK)}</span>
          </p>
          <Link href={`/stores?pieces=${encodeURIComponent(pieceIds.join(','))}`} className="text-sm font-medium text-primary hover:underline">
            Buy these pieces <span aria-hidden="true">→</span>
          </Link>
        </div>
      </aside>
    </div>
  );
}
