import { formatSEK, type QuizAnswers } from '@stilindex/core';

const titleCase = (tag: string) => tag.charAt(0).toUpperCase() + tag.slice(1);

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/60 py-3 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm font-medium">{children}</span>
    </div>
  );
}

/** The live "Your style index" card beside the onboarding wizard. */
export function StyleIndexPanel({ answers }: { answers: QuizAnswers }) {
  const silhouettes = [...answers.trouserCuts.slice(0, 2), ...answers.topFits.slice(0, 1)].map(titleCase);
  const deptLabel = answers.department === 'all' ? '' : titleCase(answers.department);
  const style = answers.styleTags[0] ? titleCase(answers.styleTags[0]) : 'Streetwear';
  const profileName = answers.name?.trim() || [deptLabel, style].filter(Boolean).join(' ') || 'Your profile';

  return (
    <aside aria-label="Your style index" className="rounded-xl border bg-card p-5 @2xl:sticky @2xl:top-4">
      <h2 className="price mb-4 text-sm font-bold tracking-[0.15em]">YOUR STYLE INDEX</h2>
      <Row label="Profile">{profileName}</Row>
      <Row label="Outfit budget">
        <span className="price text-primary">
          {formatSEK(answers.budgetMinSEK).replace(/\s*kr$/, '')}–{formatSEK(answers.budgetMaxSEK)}
        </span>
      </Row>
      <Row label="Silhouettes">{silhouettes.length ? silhouettes.join(', ') : '—'}</Row>
      <Row label="Excluded">
        <span className={answers.exclusions.length ? 'text-warning' : ''}>
          {answers.exclusions.length ? `${answers.exclusions.length} rules active` : 'none'}
        </span>
      </Row>
      <p className="mt-4 rounded-lg bg-secondary/40 p-3 text-xs text-muted-foreground">
        <span aria-hidden="true">🛡 </span>
        Your profile, store cache, and try-on photos stay on your own computer. You can edit any rule later from the top
        bar.
      </p>
    </aside>
  );
}
