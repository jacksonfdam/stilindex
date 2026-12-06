'use client';

import { useId, useState, type FormEvent } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { FAL_KEY_PATTERN } from '@/lib/tryon/key-vault';
import { forgetFalKey, saveFalKey, unlockFalKey, useFalKey, type FalKeyState } from './useFalKey';

const MIN_PASSPHRASE = 8;

const STATE_TEXT: Record<FalKeyState, string> = {
  none: 'No key yet.',
  session: 'Key set for this tab. It is forgotten when the tab closes.',
  locked: 'A key is saved on this device. Unlock it with your passphrase.',
  unlocked: 'Saved key unlocked for this tab.',
  corrupt: 'The saved key could not be read. Enter it again.',
};

const input = 'min-h-11 w-full rounded-md border border-input bg-background px-3 text-base aria-invalid:border-destructive';
const button = 'min-h-11 rounded-md border border-input px-3 text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50';

function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      <span aria-hidden="true">⚠ </span>
      <span className="sr-only">Error: </span>
      {message}
    </p>
  );
}

/** Enter, remember, unlock or forget the fal.ai key. The key itself is never shown back. */
function KeyForm() {
  const uid = useId();
  const { state } = useFalKey();
  const [key, setKey] = useState('');
  const [remember, setRemember] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [unlockPhrase, setUnlockPhrase] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmingForget, setConfirmingForget] = useState(false);

  const validate = (): Record<string, string> => {
    const found: Record<string, string> = {};
    if (!FAL_KEY_PATTERN.test(key.trim())) found.key = 'Paste the key from your fal.ai dashboard. It has no spaces.';
    if (remember && passphrase.length < MIN_PASSPHRASE) found.passphrase = `Use at least ${MIN_PASSPHRASE} characters.`;
    if (remember && confirm !== passphrase) found.confirm = 'The two passphrases differ.';
    return found;
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      document.getElementById(`${uid}-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const outcome = await saveFalKey(key, remember ? { passphrase } : null);
      setKey('');
      setPassphrase('');
      setConfirm('');
      const forTab = outcome.tab === 'memory' ? 'Key set for this tab until it reloads: this browser blocks storage.' : 'Key set for this tab.';
      setStatus(
        outcome.device === 'saved'
          ? 'Key saved on this device, encrypted with your passphrase.'
          : outcome.device === 'not-saved'
            ? `This browser did not let the key be saved on this device. ${forTab}`
            : forTab,
      );
    } catch (error) {
      setErrors({ key: error instanceof Error ? error.message : 'The key could not be saved.' });
    } finally {
      setBusy(false);
    }
  };

  const unlock = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const result = await unlockFalKey(unlockPhrase);
    setBusy(false);
    setUnlockPhrase('');
    if (result === 'ok') setStatus('Key unlocked for this tab.');
    else setErrors({ unlock: result === 'wrong-passphrase' ? 'That passphrase does not unlock the saved key.' : STATE_TEXT.corrupt });
  };

  const forget = () => {
    forgetFalKey();
    setConfirmingForget(false);
    setStatus('Key forgotten on this tab and this device.');
  };

  const described = (field: string, hint?: string) =>
    [hint, errors[field] ? `${uid}-${field}-error` : undefined].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm">{STATE_TEXT[state]}</p>

      {state === 'locked' && (
        <form onSubmit={unlock} noValidate className="flex flex-col gap-2">
          <label htmlFor={`${uid}-unlock`} className="text-sm font-medium">
            Passphrase
          </label>
          <input
            id={`${uid}-unlock`}
            type="password"
            autoComplete="current-password"
            value={unlockPhrase}
            onChange={(event) => setUnlockPhrase(event.target.value)}
            aria-invalid={errors.unlock ? 'true' : 'false'}
            aria-describedby={described('unlock')}
            className={input}
          />
          <FieldError id={`${uid}-unlock-error`} message={errors.unlock} />
          <button type="submit" className={`${button} border-primary text-primary`} disabled={busy || unlockPhrase === ''}>
            Unlock
          </button>
        </form>
      )}

      <form onSubmit={save} noValidate className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-key`} className="text-sm font-medium">
            {state === 'none' || state === 'corrupt' ? 'fal.ai key' : 'Replace the key'}
          </label>
          <p id={`${uid}-key-hint`} className="text-xs text-muted-foreground">
            Create one at fal.ai under API keys. Runs are billed to your fal.ai account.
          </p>
          <input
            id={`${uid}-key`}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            aria-invalid={errors.key ? 'true' : 'false'}
            aria-describedby={described('key', `${uid}-key-hint`)}
            className={`${input} price`}
          />
          <FieldError id={`${uid}-key-error`} message={errors.key} />
        </div>

        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="size-5 accent-primary" />
          Remember on this device
        </label>

        {remember && (
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${uid}-passphrase`} className="text-sm font-medium">
                Passphrase (at least {MIN_PASSPHRASE} characters)
              </label>
              <p id={`${uid}-passphrase-hint`} className="text-xs text-muted-foreground">
                Encrypts the key on this device. You type it once per session. It cannot be recovered.
              </p>
              <input
                id={`${uid}-passphrase`}
                type="password"
                autoComplete="new-password"
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
                aria-invalid={errors.passphrase ? 'true' : 'false'}
                aria-describedby={described('passphrase', `${uid}-passphrase-hint`)}
                className={input}
              />
              <FieldError id={`${uid}-passphrase-error`} message={errors.passphrase} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${uid}-confirm`} className="text-sm font-medium">
                Passphrase again
              </label>
              <input
                id={`${uid}-confirm`}
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                aria-invalid={errors.confirm ? 'true' : 'false'}
                aria-describedby={described('confirm')}
                className={input}
              />
              <FieldError id={`${uid}-confirm-error`} message={errors.confirm} />
            </div>
          </>
        )}

        <button type="submit" className={`${button} border-primary text-primary`} disabled={busy}>
          {busy ? 'Saving…' : 'Save key'}
        </button>
      </form>

      {state !== 'none' &&
        (confirmingForget ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${button} border-destructive text-destructive`} onClick={forget}>
              Forget the key
            </button>
            <button type="button" className={button} onClick={() => setConfirmingForget(false)}>
              Keep it
            </button>
          </div>
        ) : (
          <button type="button" className={button} onClick={() => setConfirmingForget(true)}>
            Forget key
          </button>
        ))}

      <p className="text-xs text-muted-foreground">
        Your key stays in this browser. It is sent only to fal.ai, through this app running on your machine, when you start a try-on.
      </p>
      <p role="status" aria-live="polite" className="text-sm text-primary">
        {status}
      </p>
    </div>
  );
}

/** The header button that opens the key drawer, showing whether a key is ready. */
export function KeyDrawer() {
  const { state } = useFalKey();
  const ready = state === 'session' || state === 'unlocked';
  return (
    <Sheet>
      <SheetTrigger
        render={<button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-input px-3 text-sm hover:bg-secondary" />}
      >
        <span aria-hidden="true" className={ready ? 'text-primary' : 'text-muted-foreground'}>
          ●
        </span>
        Try-on key
        <span className="sr-only">{ready ? ' (ready)' : state === 'locked' ? ' (locked)' : ' (not set)'}</span>
      </SheetTrigger>
      <SheetContent side="right" className="w-[min(24rem,100dvw-1.5rem)] overflow-y-auto overscroll-contain p-4">
        <SheetHeader className="p-0">
          <SheetTitle>Try-on key</SheetTitle>
          <SheetDescription>Your own fal.ai key, used only for try-on.</SheetDescription>
        </SheetHeader>
        <KeyForm />
      </SheetContent>
    </Sheet>
  );
}
