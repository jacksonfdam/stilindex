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
| H&M | store-specific | **Works through Cloudflare.** 1 582 products from 48 pages (deep): tops, bottoms, outerwear, accessories and 159 pairs of shoes | agent-browser was refused on the first page ("Access Denied", 2026-12-05). Cloudflare Browser Run was answered normally on 2026-12-06. Women's (2026-12-08, normal, Cloudflare): 959 products from 27 pages, read from the women's category pages the parser now knows (322 tops, 107 outerwear, 321 bottoms, 103 shoes, 106 accessories). H&M did not refuse: the crawl no longer asks for the home page, which answered a women's crawl with a challenge page earlier that day. No reduced price appeared. |
| Zalando | store-specific (since 2026-12-08) | **Works through Cloudflare.** 705 products from 24 pages (normal, 2026-12-08): 196 tops, 155 outerwear, 161 bottoms, 110 shoes, 83 accessories. Shallow gave 306 from 8 pages | The store-specific parser was written from pages a crawl saved on 2026-12-08 (`STILINDEX_SAVE_PAGES`). Every product has its brand on its own (87 brands), and 27 carry a regular price they are reduced from. `?p=2` and `?p=3` were followed for all 8 categories. The rendered pages 2 and 3 repeat products 6 to 20 of page 1, so about 15 cards per later page are ones already read; the catalog keeps each product once. The generic parser it replaced found only tops, shoes and accessories (156 products) and put the brand inside the title. Women's (2026-12-08, normal, Cloudflare): 864 products from 30 pages from the women's category pages (266 tops, 178 outerwear, 233 bottoms, 87 shoes, 100 accessories), 117 brands, 19 reduced. Before those pages were known, a women's crawl read 170 products from 4 filtered or search pages. |
| Kappahl | store-specific | **Works.** 98 products from 5 pages, with agent-browser (shallow) and Obscura (deep) | Prices, titles, images (`static.kappahl.com`) and product links are correct in Browse and on a look page. Kappahl has no men's shoe category. |
| Gina Tricot | store-specific | **Works for knitwear.** 89 products from the known knitwear pages; 4 cards skipped as incomplete | Womenswear only: a men's crawl correctly reports that the store has nothing in that department. Other categories were not found from the entry page. |
| Boozt | generic, "not inspected" | **Nothing crawlable.** robots.txt disallows all 9 category pages, so none were read (Cloudflare, deep) | The store's own choice, and STILINDEX respects it. |
| Carlings | generic, "not inspected" | **Blocked.** robots.txt answered 403, so nothing was requested (Obscura, deep) | Treated as a refusal, as designed. |
| Lindex | store-specific (since 2026-12-08), womenswear | **Works for womenswear.** 297 products from 9 pages (Obscura, shallow, 2026-12-08): 108 tops, 48 outerwear, 105 bottoms, 36 accessories. A men's crawl reports that the store has nothing in that department | Written from pages crawls saved on 2026-12-08: the home page, /se/dam (its menu gives the women's categories) and two listings. Products are read from the page data (`__NUXT_DATA__`), so Obscura, which does not render the product cards, works too. On the two pages Cloudflare rendered, all 36 product links and image addresses the parser builds match the ones the store's own cards show. All 298 products on the crawled pages carried only a regular price, so none was skipped. More products load with a "Visa mer" button, so only the first 36 of each category are read. No shoe category was in the menu. |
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
- Women's listings for Kappahl beyond one shallow crawl (167 products from 8 pages found from the home page, 2026-12-08).
- Whether Zalando's later pages hold other products in the place of the 15 it repeats from page 1.
- Whether the H&M and Zalando results look right product by product in Browse
  (counts and categories were checked, individual cards were not).
