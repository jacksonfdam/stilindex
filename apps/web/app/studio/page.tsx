import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Studio } from '@/components/tryon/Studio';
import { lookHref, decodePieces } from '@/lib/pieces';
import { resolveLook } from '@/lib/server/looks';
import { loadContext } from '@/lib/server/request';
import { REFUSAL_TEXT, tryOnPlan } from '@/lib/tryon/eligibility';

export const metadata: Metadata = { title: 'Try-on studio' };

export default function StudioPage({ searchParams }: PageProps<'/studio'>) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 id="content" tabIndex={-1} className="display text-3xl outline-none">
          Try-on Studio
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          See your complete look on a photo of yourself. Everything runs locally unless you choose a fal.ai cloud model.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the look…</p>}>
        <StudioForLook searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StudioForLook({ searchParams }: Pick<PageProps<'/studio'>, 'searchParams'>) {
  const ids = decodePieces((await searchParams).pieces);
  const { look } = resolveLook(ids, await loadContext());
  const plan = look ? tryOnPlan(look) : ({ ok: false, reason: 'empty' } as const);

  if (!look || !plan.ok) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p>{REFUSAL_TEXT[plan.ok ? 'empty' : plan.reason]}</p>
        <Link href={look ? lookHref(ids) : '/'} className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm hover:bg-secondary">
          {look ? 'Back to the look' : 'Back to looks'}
        </Link>
      </div>
    );
  }

  return <Studio title={look.title} pieces={plan.pieces} totalSEK={look.totalSEK} pieceIds={ids} />;
}
