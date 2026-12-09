'use client';

import { useId } from 'react';

/** What happens to the photo, at whose cost, and the user's agreement, given once per session. */
export function ConsentNotice({
  mode,
  costUSD,
  agreed,
  onAgree,
}: {
  mode: 'local' | 'fal';
  costUSD: number;
  agreed: boolean;
  onAgree: (agreed: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2 rounded-md border border-warning/50 p-3 text-sm">
      {mode === 'local' ? (
        <p>
          Your photo stays on <strong>this computer</strong>: it is dressed by the model running here and is never sent to fal.ai. The app does download the
          pieces’ pictures from their stores to dress it. There is no cost.
        </p>
      ) : (
        <p>
          Your photo and the pieces’ pictures are sent to <strong>fal.ai</strong> and processed under <strong>your own fal.ai account</strong>. This step costs
          about <span className="price">${costUSD.toFixed(2)}</span> there.
        </p>
      )}
      <p className="text-muted-foreground">Use a photo of yourself, or of someone who has agreed to it.</p>
      <label htmlFor={id} className="flex min-h-11 items-center gap-2">
        <input id={id} type="checkbox" checked={agreed} onChange={(event) => onAgree(event.target.checked)} className="size-5 accent-primary" />
        I understand, and the photo is mine or used with consent.
      </label>
    </div>
  );
}
