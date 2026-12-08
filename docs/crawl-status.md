# What the crawl was verified against

Every result below comes from the real app and worker, crawling from a
development machine with honest backends only: no stealth options, robots.txt
followed, one page at a time. The first round (2026-12-05) used agent-browser
at depth "shallow" from a work network that could not open four of the
stores. The second round (2026-12-06) added Obscura and Cloudflare Browser Run
and reached all seven stores, mostly at depth "deep".

## Stores

| Store | Parser | Live result | Notes |
|---|---|---|---|
| H&M | store-specific | **Works through Cloudflare.** 1 582 products from 48 pages (deep): tops, bottoms, outerwear, accessories and 159 pairs of shoes | agent-browser was refused on the first page ("Access Denied", 2026-12-05). Cloudflare Browser Run was answered normally on 2026-12-06. |
| Zalando | generic, "not inspected" | **Works through Cloudflare.** 196 products from 6 pages (shallow) | Read with the generic extractor; the parser has not been inspected against the store's pages. |
| Kappahl | store-specific | **Works.** 98 products from 5 pages, with agent-browser (shallow) and Obscura (deep) | Prices, titles, images (`static.kappahl.com`) and product links are correct in Browse and on a look page. Kappahl has no men's shoe category. |
| Gina Tricot | store-specific | **Works for knitwear.** 89 products from the known knitwear pages; 4 cards skipped as incomplete | Womenswear only: a men's crawl correctly reports that the store has nothing in that department. Other categories were not found from the entry page. |
| Boozt | generic, "not inspected" | **Nothing crawlable.** robots.txt disallows all 9 category pages, so none were read (Cloudflare, deep) | The store's own choice, and STILINDEX respects it. |
| Carlings | generic, "not inspected" | **Blocked.** robots.txt answered 403, so nothing was requested (Obscura, deep) | Treated as a refusal, as designed. |
| Lindex | generic, "not inspected" | **Failed.** The generic parser could not find the store's category pages on its home page (Obscura, deep) | Needs a store-specific parser. |
| Dressmann | generic, "not inspected" | **Not verified.** Added but not yet crawled live | Runs on the generic parser until someone verifies a crawl. |
| Brothers | generic, "not inspected" | **Not verified.** Added but not yet crawled live | Runs on the generic parser until someone verifies a crawl. |
| Jack & Jones | generic, "not inspected" | **Not verified.** Added but not yet crawled live | Runs on the generic parser until someone verifies a crawl. |
| Uniqlo | generic, "not inspected" | **Not verified.** Added but not yet crawled live | Runs on the generic parser until someone verifies a crawl. |

With H&M and Zalando crawled, the catalog has shoes for men, so complete
suggested looks across several stores are possible.

## Sizes and stock

The "Check sizes and stock" action ran against Kappahl product pages without
being refused, but those pages carry no structured size or stock data. The
products correctly stay "listed" (unconfirmed) rather than being shown as in
stock. Reading sizes from Kappahl product pages needs a store-specific detail
parser. It has not been tried on the other stores.

## Backends

| Backend | Verified live |
|---|---|
| agent-browser 0.45.0 | Yes: Kappahl and Gina Tricot; refused by H&M |
| Obscura 0.2.8 (Homebrew) | Yes: Kappahl; also reached Carlings and Lindex |
| Cloudflare Browser Run | Yes: H&M and Zalando; also reached Boozt |
| browser-use | No: detected, but no model call was made |

## Worker behaviour checked in the running app

- Ctrl-C stops the worker cleanly (exit code 0).
- A worker killed outright mid-crawl and restarted at once: its job turned
  "failed" with "The crawl worker stopped before this finished." once its
  lease ran out, and no browser session was left behind.
- Clicking Crawl twice quickly queued one job.
- "Reset to samples" is disabled while a crawl runs, and the API refuses it (409).
- A new backend (Obscura installed while the worker ran) was picked up within
  a minute, without a restart.

## Not verified

- Reduced-price markup on H&M and Gina Tricot (no reduced product was on the inspected pages).
- Women's listings for H&M, Kappahl and Zalando.
- Whether the H&M and Zalando results look right product by product in Browse
  (counts and categories were checked, individual cards were not).
