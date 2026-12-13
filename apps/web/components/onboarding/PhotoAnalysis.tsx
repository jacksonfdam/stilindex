'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { DEFAULT_PROFILE, type Department, type StyleReport } from '@stilindex/core';
import { callApi } from '@/lib/api';
import { checkPhoto, reencodePhoto } from '@/lib/tryon/images';
import type { AnalysisStatus } from '@/lib/local-analysis/status';
import type { AnalysisRunState } from '@/lib/local-analysis/runs';
import { StyleQuiz } from './StyleQuiz';
import { ReportCard } from './ReportCard';

type Phase =
  | { name: 'probing' }
  | { name: 'quiz' }
  | { name: 'ready' }
  | { name: 'working'; note: string }
  | { name: 'done'; report: StyleReport }
  | { name: 'error'; message: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const button = 'min-h-11 rounded-md border border-input px-4 text-sm hover:bg-secondary disabled:opacity-40';

/**
 * The onboarding photo path. Probes the local vision model; when it is absent,
 * it falls back to the text quiz, so the feed never depends on Ollama. The
 * photo is re-encoded in the browser (stripping metadata) and sent to the
 * local server only.
 */
export function PhotoAnalysis({ seededDefaultId, onDone }: { seededDefaultId?: string; onDone?: () => void }) {
  const router = useRouter();
  const uid = useId();
  const [phase, setPhase] = useState<Phase>({ name: 'probing' });
  const [department, setDepartment] = useState<Department>('men');
  const [budgetMin, setBudgetMin] = useState(DEFAULT_PROFILE.budgetMinSEK);
  const [budgetMax, setBudgetMax] = useState(DEFAULT_PROFILE.budgetMaxSEK);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    callApi<AnalysisStatus>('GET', '/api/analysis/local/status').then((result) => {
      if (!live) return;
      setPhase(result.ok && result.data.available ? { name: 'ready' } : { name: 'quiz' });
    });
    return () => {
      live = false;
    };
  }, []);

  async function onFile(file: File) {
    const check = checkPhoto(file);
    if (!check.ok) {
      setPhase({ name: 'error', message: check.message });
      return;
    }
    setPhase({ name: 'working', note: 'Preparing the photo…' });
    let photo: Blob;
    try {
      photo = await reencodePhoto(file);
    } catch (error) {
      setPhase({ name: 'error', message: error instanceof Error ? error.message : 'This photo could not be read.' });
      return;
    }

    const form = new FormData();
    form.set('photo', photo, 'me.jpg');
    const started = await callApi<{ id: string }>('POST', '/api/analysis/local/runs', form);
    if (!started.ok) {
      setPhase({ name: 'error', message: started.message });
      return;
    }

    setPhase({ name: 'working', note: 'Reading your style…' });
    for (let i = 0; i < 150; i += 1) {
      await sleep(2000);
      const polled = await callApi<AnalysisRunState>('GET', `/api/analysis/local/runs/${started.data.id}`);
      if (!polled.ok) {
        setPhase({ name: 'error', message: polled.message });
        return;
      }
      if (polled.data.status === 'failed') {
        setPhase({ name: 'error', message: polled.data.message });
        return;
      }
      if (polled.data.status === 'done') {
        const report = await callApi<StyleReport>('GET', `/api/analysis/local/runs/${polled.data.runId}/report`);
        setPhase(report.ok ? { name: 'done', report: report.data } : { name: 'error', message: report.message });
        return;
      }
    }
    setPhase({ name: 'error', message: 'The analysis took too long. Try again.' });
  }

  async function createProfiles() {
    setSaving(true);
    const result = await callApi<{ activeId: string }>('POST', '/api/analysis/local/profiles', {
      department,
      budget: { minSEK: budgetMin, maxSEK: budgetMax },
      seededDefaultId,
    });
    setSaving(false);
    if (!result.ok) {
      setPhase({ name: 'error', message: result.message });
      return;
    }
    if (onDone) onDone();
    else router.refresh();
  }

  if (phase.name === 'probing') return <p className="text-sm text-muted-foreground">Looking for a local stylist…</p>;
  if (phase.name === 'quiz')
    return <StyleQuiz mode={onDone ? 'new' : 'onboarding'} seededDefaultId={seededDefaultId} onDone={onDone} />;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="display text-3xl">Your Style Report</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Upload a photo of yourself and a local model reads your style — hair, colours, silhouettes and accessories —
          then builds your occasion profiles. Everything runs on this computer; the photo is never uploaded.
        </p>
      </div>

      {phase.name === 'error' && (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          {phase.message}
        </p>
      )}

      {phase.name === 'working' ? (
        <p role="status" className="text-sm text-muted-foreground">
          {phase.note}
        </p>
      ) : phase.name === 'done' ? (
        <div className="flex flex-col gap-4">
          <ReportCard report={phase.report} />
          <fieldset className="flex flex-col gap-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-medium">Build my profiles</legend>
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium">Department</span>
              <div className="flex gap-2">
                {(['men', 'women', 'all'] as Department[]).map((value) => (
                  <label key={value} className={`cursor-pointer rounded-md border px-3 py-2 text-sm ${department === value ? 'border-primary bg-secondary' : 'border-input'}`}>
                    <input type="radio" name={`${uid}-dept`} className="sr-only" checked={department === value} onChange={() => setDepartment(value)} />
                    {value === 'all' ? 'All' : value === 'men' ? 'Men' : 'Women'}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex flex-col gap-1 text-sm">
                Budget from (SEK)
                <input type="number" min={0} value={budgetMin} onChange={(e) => setBudgetMin(Number(e.target.value))} className="min-h-11 w-32 rounded-md border border-input bg-background px-3" />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Budget to (SEK)
                <input type="number" min={0} value={budgetMax} onChange={(e) => setBudgetMax(Number(e.target.value))} className="min-h-11 w-32 rounded-md border border-input bg-background px-3" />
              </label>
            </div>
            <div>
              <button type="button" className={button} onClick={createProfiles} disabled={saving || budgetMin > budgetMax}>
                {saving ? 'Creating…' : 'Create my profiles'}
              </button>
            </div>
          </fieldset>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onFile(file);
            }}
          />
          <button type="button" className={button} onClick={() => fileInput.current?.click()}>
            Upload a photo
          </button>
          <button type="button" className="text-sm text-muted-foreground underline" onClick={() => setPhase({ name: 'quiz' })}>
            Prefer to answer a few questions instead?
          </button>
        </div>
      )}
    </div>
  );
}
