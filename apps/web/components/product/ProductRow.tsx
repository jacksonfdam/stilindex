'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface ProductRowProps {
  title: string;
  /** How many products the row holds, shown beside the title. */
  count: number;
  /** The row's items, each already wrapped in an `<li>`. */
  children: ReactNode;
}

/**
 * A horizontally scrolling row of products with previous and next buttons.
 * The row scrolls natively (touch, trackpad, keyboard); the buttons move it
 * by one screenful and switch off at either end.
 */
export function ProductRow({ title, count, children }: ProductRowProps) {
  const headingId = useId();
  const scroller = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const scrollBy = (direction: -1 | 1) => {
    const el = scroller.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: reduced ? 'auto' : 'smooth' });
  };

  const arrow =
    'inline-flex size-11 items-center justify-center rounded-full border border-input text-lg hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          {title} <span className="price text-sm font-normal text-muted-foreground">{count}</span>
        </h2>
        <div className="flex gap-2">
          <button type="button" className={arrow} onClick={() => scrollBy(-1)} disabled={atStart} aria-label={`Previous ${title}`}>
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" className={arrow} onClick={() => scrollBy(1)} disabled={atEnd} aria-label={`Next ${title}`}>
            <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>
      <ul
        ref={scroller}
        role="list"
        onScroll={measure}
        className="relative flex snap-x gap-3 overflow-x-auto overscroll-x-contain pb-2 sm:gap-4"
      >
        {children}
      </ul>
    </section>
  );
}
