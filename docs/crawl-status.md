# What the crawl was verified against

Checked on 2026-12-05 from a development machine, with the agent-browser
backend driving the Chrome already installed there, at depth "shallow". Each
store was crawled once or twice through the real app and worker. Nothing was
disguised: the browser identified itself as headless Chrome.

## Stores

| Store | Parser | Live result | Notes |
|---|---|---|---|
| Kappahl | store-specific | **Works.** 98 products from 5 pages, none dropped | Prices, titles, images (`static.kappahl.com`) and product links are correct in Browse and on a look page. Kappahl has no men's shoe category, so with only Kappahl crawled no complete men's look exists and the feed says so. |
| Gina Tricot | store-specific | **Works for knitwear.** 89 products from the two known knitwear pages; 4 cards skipped as incomplete | Womenswear only: needs a profile with department "women" or "all". Finding other categories from the entry page added nothing; the links the store renders were not inspected further. |
| H&M | store-specific | **Blocked** on the first page ("Access Denied") | The crawl stopped at once and reported it, as designed. The H&M parser is tested against fixtures in the recorded page shape only. Another backend (for example Cloudflare Browser Run) may be treated differently; not tried. |
| Zalando, Boozt, Carlings, Lindex | generic, "not inspected" | **Not run** | These sites could not be opened from the development environment (blocked by an organisation policy there), so nothing was requested from them. Run a crawl yourself to find out. |

## Sizes and stock

The "Check sizes and stock" action ran against three Kappahl product pages
without being refused, but those pages carry no structured size or stock
data. The products correctly stay "listed" (unconfirmed) rather than being
shown as in stock. Reading sizes from Kappahl product pages needs a
store-specific detail parser.

## Backends

| Backend | Verified live |
|---|---|
| agent-browser 0.45.0 | Yes: the crawls above |
| Obscura | No: not installed |
| Cloudflare Browser Run | No: no credentials configured; written from its documentation |
| browser-use | No: no paid model call was made; the script follows its documentation |

## Worker behaviour checked in the running app

- Ctrl-C stops the worker cleanly (exit code 0).
- A worker killed outright mid-crawl and restarted at once: its job turned
  "failed" with "The crawl worker stopped before this finished." once its
  lease ran out, and no browser session was left behind.
- Clicking Crawl twice quickly queued one job.
- "Reset to samples" is disabled while a crawl runs, and the API refuses it (409).

## Not verified

- Paging beyond the first page for Kappahl and Gina Tricot (shallow crawls read one page per category).
- Reduced-price markup on H&M and Gina Tricot (no reduced product was on the inspected pages).
- Women's listings for H&M and Kappahl.
