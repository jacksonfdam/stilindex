/**
 * Small drawings of the app's screens, built from the same colours and type
 * instead of screenshots. Brands are the invented sample brands; store names
 * are plain text chips. Each preview is one image to assistive technology,
 * described by its label, and captioned as an illustration.
 */
import type { ReactNode } from 'react';
import { formatSek } from '@/lib/format';

function Frame({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <figure className={`flex flex-col gap-2 ${className}`}>
      <div role="img" aria-label={`Illustration: ${label}`} className="rounded-xl border bg-card p-4 shadow-[0_24px_60px_-30px_rgb(0_0_0/0.8)] sm:p-5">
        {children}
      </div>
      <figcaption className="text-xs text-muted-foreground" aria-hidden="true">
        Illustration: invented products and prices.
      </figcaption>
    </figure>
  );
}

const Store = ({ name }: { name: string }) => (
  <span className="rounded border px-1.5 py-0.5 text-[0.6875rem] uppercase tracking-wider text-muted-foreground">{name}</span>
);

const Swatch = ({ colour }: { colour: string }) => (
  <span className="block size-10 shrink-0 rounded-md bg-tile p-1.5">
    <span className="block size-full rounded-sm" style={{ background: colour }} />
  </span>
);

const LOOK = [
  { slot: 'Top', brand: 'Kolmörk', title: 'Boxy heavy tee', store: 'H&M', price: 249, colour: '#1c1c22' },
  { slot: 'Outerwear', brand: 'Nordvakt', title: 'Wool overshirt', store: 'Kappahl', price: 899, colour: '#4a4a52' },
  { slot: 'Bottom', brand: 'Asfalt Studio', title: 'Wide-leg trousers', store: 'Zalando', price: 799, colour: '#2b2b30' },
  { slot: 'Shoes', brand: 'Tunnelverk', title: 'Leather derby', store: 'Boozt', price: 1299, colour: '#121214' },
];

/** A suggested look mixing four stores, with its total against the budget. */
export function LookPreview() {
  const total = LOOK.reduce((sum, piece) => sum + piece.price, 0);
  const min = 2000;
  const max = 4500;
  return (
    <Frame
      label={`An example look from four stores: total ${formatSek(total)}, inside a budget of ${formatSek(min)} to ${formatSek(max)}.`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">Dark minimal</span>
        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">Inside budget</span>
      </div>
      <ul className="mt-4 flex flex-col gap-2.5">
        {LOOK.map((piece) => (
          <li key={piece.slot} className="flex items-center gap-3">
            <Swatch colour={piece.colour} />
            <span className="min-w-0 flex-1">
              <span className="block text-[0.6875rem] uppercase tracking-wider text-muted-foreground">{piece.slot}</span>
              <span className="block truncate text-sm">
                {piece.brand} · {piece.title}
              </span>
            </span>
            <span className="flex flex-col items-end gap-1">
              <span className="price text-sm">{formatSek(piece.price)}</span>
              <Store name={piece.store} />
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 border-t pt-3">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="price font-semibold">{formatSek(total)}</span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-secondary">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (total / max) * 100)}%` }} />
        </div>
        <p className="price mt-1.5 text-xs text-muted-foreground">
          {formatSek(min)} – {formatSek(max)}
        </p>
      </div>
    </Frame>
  );
}

const MATRIX = [
  { piece: 'Wide-leg trousers', offers: [799, 849, null, 699] },
  { piece: 'Wool overshirt', offers: [null, 899, 949, 1049] },
  { piece: 'Leather derby', offers: [1399, null, 1299, 1349] },
];
const MATRIX_STORES = ['Zalando', 'Kappahl', 'Boozt', 'Carlings'];

/** The piece-by-store price table, with the cheapest offer marked. */
export function MatrixPreview() {
  return (
    <Frame label="An example price table: each piece of a look across four stores, with the cheapest offer for each piece highlighted.">
      <div className="grid grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))] gap-x-2 text-xs sm:text-sm">
        <span />
        {MATRIX_STORES.map((store) => (
          <span key={store} className="truncate pb-2 text-[0.625rem] uppercase tracking-wider text-muted-foreground sm:text-[0.6875rem]">
            {store}
          </span>
        ))}
        {MATRIX.map((row) => {
          const cheapest = Math.min(...row.offers.filter((offer): offer is number => offer !== null));
          return [
            <span key={row.piece} className="truncate border-t py-2.5 pr-1">
              {row.piece}
            </span>,
            ...row.offers.map((offer, index) => (
              <span
                key={`${row.piece}-${index}`}
                className={`price border-t py-2.5 ${offer === cheapest ? 'font-semibold text-primary' : offer === null ? 'text-muted-foreground/50' : ''}`}
              >
                {offer === null ? '–' : formatSek(offer).replace(' kr', '')}
              </span>
            )),
          ];
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Prices in kr. Stock shows as “listed” until you check sizes.</p>
    </Frame>
  );
}

const CHIPS = { on: ['Wide-leg', 'Baggy', 'Black', 'Grey', 'Minimal'], off: ['Slim', 'Neon', 'Logos'] };

/** The style profile: fits and colours that rank looks, and exclusions that filter them out. */
export function ProfilePreview() {
  return (
    <Frame label="An example style profile: wide-leg, baggy, black, grey and minimal are preferred; slim, neon and logos are excluded; budget 2 000 to 4 500 kr.">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">Style profile</span>
      <div className="mt-3 flex flex-wrap gap-2">
        {CHIPS.on.map((chip) => (
          <span key={chip} className="rounded-full border border-primary/60 px-2.5 py-1 text-sm text-primary">
            ✓ {chip}
          </span>
        ))}
      </div>
      <span className="mt-4 block text-xs uppercase tracking-wider text-muted-foreground">Never show</span>
      <div className="mt-2 flex flex-wrap gap-2">
        {CHIPS.off.map((chip) => (
          <span key={chip} className="rounded-full border px-2.5 py-1 text-sm text-muted-foreground line-through decoration-muted-foreground/60">
            {chip}
          </span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {[
          ['Minimum', 2000],
          ['Maximum', 4500],
        ].map(([label, amount]) => (
          <span key={label} className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className="price rounded-md border border-input px-2.5 py-1.5 text-sm">{formatSek(amount as number)}</span>
          </span>
        ))}
      </div>
    </Frame>
  );
}

/** Try-on: the person's photo and the pieces in, one dressed image out, then an optional 3D model. */
export function TryOnPreview() {
  const figure = (fill: string, outfit: boolean) => (
    <svg viewBox="0 0 60 140" className="h-full w-auto" aria-hidden="true">
      <circle cx="30" cy="16" r="10" fill={fill} />
      <rect x="16" y="30" width="28" height="44" rx="8" fill={outfit ? '#4a4a52' : fill} />
      <rect x="18" y="72" width="11" height="54" rx="5" fill={outfit ? '#2b2b30' : fill} />
      <rect x="31" y="72" width="11" height="54" rx="5" fill={outfit ? '#2b2b30' : fill} />
      {outfit && <rect x="15" y="124" width="30" height="7" rx="3" fill="#121214" />}
    </svg>
  );
  return (
    <Frame label="Try-on: your photo and the look's pieces go in, one image of you wearing the whole look comes out, with an optional 3D model.">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="flex h-40 items-center justify-center rounded-lg bg-tile py-3 sm:h-48">{figure('#b9b9c2', false)}</div>
        <span className="text-xl text-primary" aria-hidden="true">
          →
        </span>
        <div className="flex h-40 items-center justify-center rounded-lg bg-tile py-3 sm:h-48">{figure('#b9b9c2', true)}</div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Your photo + 4 pieces</span>
        <span className="price text-foreground">from $0.03 per image</span>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-md border px-3 py-2 text-xs">
        <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
        Key stored only in this browser
      </div>
    </Frame>
  );
}

const STORES = [
  { name: 'Kappahl', state: 'Done · 98 products', tone: 'text-primary' },
  { name: 'Gina Tricot', state: 'Done · 89 products', tone: 'text-primary' },
  { name: 'H&M', state: 'Blocked: access denied', tone: 'text-warning' },
  { name: 'Zalando', state: 'Never crawled', tone: 'text-muted-foreground' },
];

/** The Stores page: crawls run on request, and a refusal is shown as a refusal. */
export function StoresPreview() {
  return (
    <Frame label="The Stores page: each store is crawled on request, showing products found, or a refusal as blocked.">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">Stores</span>
      <ul className="mt-3 flex flex-col divide-y">
        {STORES.map((store) => (
          <li key={store.name} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span>{store.name}</span>
            <span className={`text-xs ${store.tone}`}>{store.state}</span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
