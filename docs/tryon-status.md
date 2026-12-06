# What try-on was verified against

Checked on 2026-12-06 from a development machine. **No live call to fal.ai
was made**: running one costs money on the key owner's account, and the
owner chose to skip it. Everything below was checked without spending
anything.

## Verified without fal.ai

| Part | How it was checked |
|---|---|
| Key in the browser only | Unit tests (key store, vault) and the browser: a session key, a remembered key encrypted with a passphrase, locking and unlocking, a wrong passphrase, a corrupted vault, forgetting the key. No request, URL or log line carried the key; only the `Authorization` header of calls to `/api/fal/proxy` did. |
| Local proxy | Unit tests with `fetch` stubbed: forwards only the user's key, never `FAL_KEY`; drops cookies; refuses requests without a key, with a malformed header, to other endpoints, other hosts or plain http. In the browser, a made-up key was forwarded to fal.ai, which answered 401, and the studio showed "fal.ai did not accept the key." with a way to try again. |
| Provider | Unit tests with a fake fal client: the request sent for each endpoint, uploads, the 401/403, no-credit, safety, unreachable-image, timeout and missing-image answers, and the key removed from error text. |
| Photos | Unit tests and the browser: HEIC refused with a message, a file that is not an image refused, a 4000×3000 photo resized to 2048×1536 and re-encoded without its metadata. |
| 3D viewer | The browser: stand-in figure, turning by drag, zoom by wheel, the three lighting presets. A broken model (faked in the page) showed "The 3D model could not be loaded here." with a download link, and the rest of the page kept working. |

## Not verified

- **Image quality.** Whether each endpoint keeps the face and body and shows
  every piece (shoes and bag included) as it looks in the product photo.
  The endpoints were never compared, so the default stays at Seedream 4,
  the cheapest.
- **Real fal.ai answers.** The exact shape of a successful answer from each
  endpoint and from Trellis 2 is taken from fal.ai's documentation and the
  `@fal-ai/client` types, not from a real response.
- **Retailer images reaching fal.ai.** Whether fal.ai can download every
  store's product images (some stores block requests from servers).
- **Loading a real Trellis 2 model in the browser.** Whether the host of the
  generated GLB allows the browser to load it. When it does not, the viewer
  shows the download link instead. Models compressed with Draco are not
  loaded either (the decoder is not fetched from a CDN) and fall back the
  same way.

## Checking it yourself

Add `FAL_KEY` to the `.env` file at the root of the repository, crawl a
store, then run:

```bash
pnpm verify:tryon --photo me.jpg --pieces kappahl:943118,kappahl:371393,kappahl:377804
```

It prints the planned calls and their expected cost before calling, and
never prints the key. Add `--endpoint <id>` once per endpoint to compare
them (Seedream 4 $0.03, Nano Banana 2 $0.08, Nano Banana Pro $0.15 per
image) and `--model` for a Trellis 2 model ($0.30). Unlike the studio, the
script sends the photo as it is, so use one without location data.

Costs actually spent while building: $0.00.
