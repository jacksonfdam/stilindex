import type { ReactNode } from 'react';
import { CopyCommand } from '@/components/CopyCommand';
import { LookPreview, MatrixPreview, ProfilePreview, StoresPreview, TryOnPreview } from '@/components/Previews';
import { DOCKER_COMMAND, REPO_URL, RUN_COMMANDS, STORE_STATUS, type StoreCheck } from '@/lib/site';

const STATUS_DOT: Record<StoreCheck, string> = {
  works: 'bg-primary',
  partial: 'bg-primary/50',
  blocked: 'bg-warning',
  failed: 'bg-warning',
  unverified: 'bg-muted-foreground/50',
};

const MORE = [
  { title: 'Browse like a shop', text: 'Every product in rows of cards per category: image, brand, colour, price and the reduced price when there is one.' },
  { title: 'Clothes you already own', text: 'Add a few pieces you have. Looks are built around them at 0 kr, so the budget goes to what is missing.' },
  { title: 'Swap one piece', text: 'Do not like the shoes? Swap them for another pair in budget while the rest of the look stays as it is.' },
  { title: 'Sizes and stock on request', text: 'One click reads the product pages of a look’s pieces for sizes and stock. Until then, stock is shown as “listed”.' },
  { title: 'Samples first', text: 'It opens on invented sample looks, clearly marked, so you can try everything before crawling a single store.' },
  { title: 'Open source', text: 'MIT licensed. Run it with one script or with Docker Compose, read every line, change what you like.' },
];

const STEPS = [
  { title: 'Start it', text: 'Clone the repository and run one script. It opens on sample looks in your browser, on your own machine.' },
  { title: 'Describe your style', text: 'Fits, palette, things you never wear, and your budget in SEK. Suggested looks follow it at once.' },
  { title: 'Crawl the stores you want', text: 'Press Crawl for a store. Its products replace the samples, and looks start mixing real offers.' },
];

const HONEST = [
  'No stealth browsers, disguised fingerprints, proxy rotation or CAPTCHA solving.',
  'Each store’s robots.txt is read first and followed.',
  'One page at a time, with a pause between pages.',
  'A store that refuses is shown as refused, never as “0 products”.',
];

const link = 'underline decoration-input underline-offset-4 hover:text-primary hover:decoration-primary';
const primaryButton =
  'inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90';
const secondaryButton = 'inline-flex min-h-11 items-center rounded-md border border-input px-4 text-sm hover:bg-secondary';

function Feature({ id, kicker, title, children, preview, flip = false }: {
  id: string;
  kicker: string;
  title: string;
  children: ReactNode;
  preview: ReactNode;
  flip?: boolean;
}) {
  return (
    <section aria-labelledby={id} className="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-14">
      <div className={`flex flex-col gap-3 ${flip ? 'md:order-2' : ''}`}>
        <span className="text-xs font-medium uppercase tracking-[0.18em] text-primary">{kicker}</span>
        <h3 id={id} className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {title}
        </h3>
        <div className="flex flex-col gap-3 text-muted-foreground text-pretty">{children}</div>
      </div>
      <div className={flip ? 'md:order-1' : ''}>{preview}</div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <a href="#content" className="text-sm font-semibold tracking-[0.2em]">
            STILINDEX
          </a>
          <nav aria-label="Page" className="flex items-center gap-1 text-sm sm:gap-4">
            <a href="#features" className="hidden min-h-11 items-center px-2 text-muted-foreground hover:text-foreground sm:inline-flex">
              Features
            </a>
            <a href="#how" className="hidden min-h-11 items-center px-2 text-muted-foreground hover:text-foreground sm:inline-flex">
              How it works
            </a>
            <a href="#run" className="inline-flex min-h-11 items-center px-2 text-muted-foreground hover:text-foreground">
              Run it
            </a>
            <a href={REPO_URL} className={`inline-flex min-h-11 items-center px-2 ${link}`}>
              GitHub
            </a>
          </nav>
        </div>
      </header>

      <main id="content" className="mx-auto flex w-full max-w-6xl flex-col gap-24 px-4 pb-20 pt-12 sm:gap-32 sm:px-6 sm:pt-20">
        <section aria-labelledby="hero-title" className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div className="flex flex-col gap-6">
            <span className="w-fit rounded-full border px-3 py-1 text-xs text-muted-foreground">
              Open source · Runs on your own computer
            </span>
            <h1 id="hero-title" className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl xl:text-6xl">
              Complete looks from seven Swedish stores, priced against your budget.
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground text-pretty">
              Tell STILINDEX your style once. It builds outfits that mix stores freely, says what each one costs and
              whether it fits your budget, and shows what every piece costs elsewhere. Then see the whole look on a
              photo of you.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#run" className={primaryButton}>
                Run it in one command
              </a>
              <a href="#features" className={secondaryButton}>
                See what it does
              </a>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              <p id="stores-title" className="text-xs text-muted-foreground">
                Store parsers, and what has been checked against the live stores so far:
              </p>
              <ul aria-labelledby="stores-title" className="flex flex-wrap gap-2">
                {STORE_STATUS.map((store) => (
                  <li key={store.name} className="flex items-center gap-1.5 rounded border px-2 py-1 text-xs">
                    <span className={`size-1.5 rounded-full ${STATUS_DOT[store.status]}`} aria-hidden="true" />
                    <span className="uppercase tracking-wider">{store.name}</span>
                    <span className="text-muted-foreground">· {store.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <LookPreview />
        </section>

        <section id="features" aria-labelledby="features-title" className="flex scroll-mt-20 flex-col gap-20 sm:gap-28">
          <div className="flex max-w-2xl flex-col gap-3">
            <h2 id="features-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Shopping-first, not another wardrobe app
            </h2>
            <p className="text-lg text-muted-foreground">
              STILINDEX is about what to buy next: the products, the looks, what they cost and where they are cheapest.
            </p>
          </div>

          <Feature id="f-profile" kicker="Style profile" title="Your fit, your palette, your limits" preview={<ProfilePreview />}>
            <p>
              Pick the cuts and colours you like and the things you never wear. Exclusions are hard filters: an
              excluded logo tee never shows up. Fit, style and palette decide which looks come first.
            </p>
            <p>Set a budget in SEK and suggested looks stay inside it. A look you build by hand may go over, and says by how much.</p>
          </Feature>

          <Feature id="f-compare" kicker="Compare" title="Every piece, in every store" preview={<MatrixPreview />} flip>
            <p>
              Each look comes with a price table, piece by store, in the spirit of a price-comparison site: price,
              stock and a link to the product, with cheaper alternatives from the other stores.
            </p>
            <p>Mix as you like: trousers from one store and a shirt from another. Lock the pieces you love and let the tool complete the rest.</p>
          </Feature>

          <Feature id="f-tryon" kicker="Try-on" title="See the whole look on you" preview={<TryOnPreview />}>
            <p>
              Upload a full-body photo and STILINDEX dresses you in the whole look, shoes and bag included, in one
              image. Turn it into a 3D model you can rotate if you want to see it from all sides.
            </p>
            <p>
              It uses your own fal.ai key, charged to your own account, with the price shown before every run. The key
              is stored only in your browser; the photo is re-encoded without location data before it is sent.
            </p>
            <p className="text-sm">
              Not yet tried with a paid call while building, so the image quality is still unproven.
            </p>
          </Feature>

          <Feature id="f-crawl" kicker="Crawling" title="Real products, crawled only when you ask" preview={<StoresPreview />} flip>
            <p>
              Nothing runs in the background. Press Crawl for a store and its public category pages are read one at a
              time, with progress you can follow and a plain reason when a store says no.
            </p>
            <p>Four interchangeable browser backends do the reading: agent-browser, Obscura, Cloudflare Browser Run and browser-use.</p>
          </Feature>

          <ul role="list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MORE.map((item) => (
              <li key={item.title} className="flex flex-col gap-2 rounded-lg border bg-card p-5">
                <h3 className="font-semibold">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="how" aria-labelledby="how-title" className="flex scroll-mt-20 flex-col gap-8">
          <h2 id="how-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
            How it works
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex flex-col gap-3 rounded-lg border p-5">
                <span className="price flex size-8 items-center justify-center rounded-full border border-primary/60 text-sm text-primary">
                  {index + 1}
                </span>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Why on your own computer? Crawling needs real browsers and long-running processes, and keeping everything
            local means your photo, your key and your profile never leave your machine.
          </p>
        </section>

        <section id="run" aria-labelledby="run-title" className="grid scroll-mt-20 grid-cols-1 gap-10 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <h2 id="run-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Run it
            </h2>
            <p className="text-muted-foreground">
              You need Node.js 22.13 or later and pnpm, on macOS or Linux (Windows through WSL or Docker). The first run
              takes a few minutes; then open <span className="price text-foreground">http://127.0.0.1:3000</span>.
            </p>
            <p className="text-sm text-muted-foreground">
              Everything else, from crawl backends to try-on costs, is in the{' '}
              <a href={`${REPO_URL}#readme`} className={link}>
                README
              </a>
              .
            </p>
          </div>
          <div className="flex flex-col gap-4">
            <ol className="flex flex-col gap-4">
              {RUN_COMMANDS.map((step) => (
                <li key={step.command}>
                  <CopyCommand label={step.label} command={step.command} />
                </li>
              ))}
            </ol>
            <div className="flex flex-col gap-2 pt-2">
              <p className="text-sm text-muted-foreground">Or, with Docker, from the cloned folder:</p>
              <CopyCommand label="Start it with Docker" command={DOCKER_COMMAND} />
            </div>
          </div>
        </section>

        <section aria-labelledby="honest-title" className="flex flex-col gap-4 rounded-xl border bg-card p-6 sm:p-8">
          <h2 id="honest-title" className="text-xl font-semibold">
            Honest crawling
          </h2>
          <ul className="grid gap-x-8 gap-y-2 text-sm text-muted-foreground sm:grid-cols-2">
            {HONEST.map((rule) => (
              <li key={rule} className="flex gap-2">
                <span className="text-primary" aria-hidden="true">
                  ✓
                </span>
                {rule}
              </li>
            ))}
          </ul>
          <p className="text-sm">You are responsible for respecting each store’s terms when you run a crawl.</p>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <span>STILINDEX is open source under the MIT licence.</span>
          <a href={REPO_URL} className={`inline-flex min-h-11 items-center ${link}`}>
            Source on GitHub
          </a>
        </div>
      </footer>
    </>
  );
}
