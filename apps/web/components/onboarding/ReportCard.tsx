import type { StyleReport } from '@stilindex/core';
import { reportToCardSections } from '@/lib/local-analysis/card-sections';

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-secondary/60 px-2.5 py-1 text-xs text-muted-foreground">{children}</span>;
}

function AdviceList({ title, items, tone }: { title: string; items: { label: string; note: string }[]; tone: 'good' | 'bad' }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className={`text-xs font-medium ${tone === 'good' ? 'text-emerald-600' : 'text-destructive'}`}>{title}</p>
      <ul role="list" className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={item.label} className="text-sm">
            <span className="font-medium">{item.label}</span>
            {item.note && <span className="text-muted-foreground"> — {item.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The style report card shown after a photo analysis. */
export function ReportCard({ report }: { report: StyleReport }) {
  const swatches = [...report.palette.neutrals, ...report.palette.accents];
  return (
    <div className="flex flex-col gap-5 rounded-lg border bg-card p-5">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h2 className="display text-2xl">{report.styleDirection.title}</h2>
          <p className="text-sm text-muted-foreground">{report.styleDirection.summary}</p>
        </div>
        <p className="price text-3xl text-primary">
          {report.scoreOutof100}
          <span className="text-base text-muted-foreground">/100</span>
        </p>
      </div>

      {report.facePresence.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {report.facePresence.map((trait) => (
            <Chip key={trait}>{trait}</Chip>
          ))}
        </div>
      )}

      {swatches.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Your palette</p>
          <div className="flex flex-wrap gap-3">
            {swatches.map((swatch) => (
              <div key={`${swatch.name}-${swatch.hex}`} className="flex flex-col items-center gap-1">
                <span className="h-9 w-9 rounded-full border" style={{ backgroundColor: swatch.hex }} aria-hidden="true" />
                <span className="text-xs text-muted-foreground">{swatch.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {reportToCardSections(report).map((section) => (
          <section key={section.title} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold tracking-tight">{section.title}</h3>
            <AdviceList title="Recommended" items={section.recommended} tone="good" />
            <AdviceList title="Not recommended" items={section.avoid} tone="bad" />
          </section>
        ))}
      </div>

      {(report.strengths.length > 0 || report.focusAreas.length > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {report.strengths.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold tracking-tight">Strengths</h3>
              <ul role="list" className="flex flex-col gap-1 text-sm">
                {report.strengths.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          )}
          {report.focusAreas.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold tracking-tight">Focus areas</h3>
              <ul role="list" className="flex flex-col gap-1 text-sm">
                {report.focusAreas.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {report.goldenRule && (
        <p className="rounded-md bg-secondary/40 p-3 text-sm italic">“{report.goldenRule}”</p>
      )}
    </div>
  );
}
