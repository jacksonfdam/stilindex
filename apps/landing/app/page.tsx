import { CopyCommand } from '@/components/CopyCommand';
import { DOCKER_COMMAND, REPO_URL, RUN_COMMANDS } from '@/lib/site';

const FEATURES = [
  {
    title: 'Your style, your budget',
    text: 'Describe your fit, palette and the things you never wear, with a budget in SEK. Every look says what it costs and whether it fits, or by how much it does not.',
  },
  {
    title: 'Every store, side by side',
    text: 'Looks mix seven Swedish stores freely: trousers from one, a shirt from another. Each piece shows where it is sold and what the alternatives cost elsewhere.',
  },
  {
    title: 'Try it on, with your own key',
    text: 'See a whole look, shoes and bag included, on a photo of you, using your own fal.ai key. Turn it into a 3D model if you like. Your key and photo stay on your computer.',
  },
];

const HONEST = [
  'No stealth browsers, disguised fingerprints, proxy rotation or CAPTCHA solving.',
  'Each store’s robots.txt is read first and followed.',
  'One page at a time, with a pause between pages.',
  'A store that refuses is shown as refused, never as “0 products”.',
];

const link = 'underline decoration-input underline-offset-4 hover:text-primary hover:decoration-primary';

export default function Home() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <span className="text-sm font-semibold tracking-[0.2em]">STILINDEX</span>
        <a href={REPO_URL} className={`inline-flex min-h-11 items-center text-sm ${link}`}>
          GitHub
        </a>
      </header>

      <main id="content" className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 pb-16 pt-8 sm:px-6 sm:pt-16">
        <section aria-labelledby="hero-title" className="flex max-w-3xl flex-col gap-5">
          <h1 id="hero-title" className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Swedish fashion, compared against your budget.
          </h1>
          <p className="text-lg text-muted-foreground text-pretty">
            STILINDEX builds complete looks from seven Swedish stores around your style, prices them in SEK and shows
            the alternatives in every other store. It runs on your own computer, and crawls a store only when you ask.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="#run"
              className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              Run it
            </a>
            <a href={REPO_URL} className="inline-flex min-h-11 items-center rounded-md border border-input px-4 text-sm hover:bg-secondary">
              Read the code on GitHub
            </a>
          </div>
        </section>

        <section aria-labelledby="features-title" className="flex flex-col gap-6">
          <h2 id="features-title" className="sr-only">
            What it does
          </h2>
          <ul role="list" className="grid gap-4 md:grid-cols-3">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="flex flex-col gap-2 rounded-lg border bg-card p-5">
                <h3 className="font-semibold">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="run" aria-labelledby="run-title" className="flex scroll-mt-8 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 id="run-title" className="text-2xl font-semibold tracking-tight">
              Run it
            </h2>
            <p className="max-w-2xl text-muted-foreground">
              You need Node.js 22.13 or later and pnpm, on macOS or Linux. The first run takes a few minutes; then open{' '}
              <span className="price text-foreground">http://127.0.0.1:3000</span>.
            </p>
          </div>
          <ol className="flex max-w-2xl flex-col gap-4">
            {RUN_COMMANDS.map((step) => (
              <li key={step.command}>
                <CopyCommand label={step.label} command={step.command} />
              </li>
            ))}
          </ol>
          <div className="flex max-w-2xl flex-col gap-2">
            <p className="text-sm text-muted-foreground">Or, with Docker, from the cloned folder:</p>
            <CopyCommand label="Start it with Docker" command={DOCKER_COMMAND} />
          </div>
        </section>

        <section aria-labelledby="honest-title" className="flex max-w-2xl flex-col gap-4 rounded-lg border bg-card p-5 sm:p-6">
          <h2 id="honest-title" className="text-lg font-semibold">
            Honest crawling
          </h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
            {HONEST.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          <p className="text-sm">You are responsible for respecting each store’s terms when you run a crawl.</p>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 border-t px-4 py-6 text-sm text-muted-foreground sm:px-6">
        <span>STILINDEX is open source under the MIT licence.</span>
        <a href={REPO_URL} className={`inline-flex min-h-11 items-center ${link}`}>
          Source on GitHub
        </a>
      </footer>
    </>
  );
}
