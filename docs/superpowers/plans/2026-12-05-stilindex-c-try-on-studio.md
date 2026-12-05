# STILINDEX Plan C — Try-On Studio

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The user enters their own fal.ai key once, uploads a photo of themselves, and sees the whole look (garments, shoes and bag) on that photo, with an optional orbitable 3D version.

**Architecture:** The key lives only in the browser: in session storage by default, or encrypted with a passphrase when remembered. Browser calls go through a local route built on `@fal-ai/server-proxy`, which forwards the user's key in the `Authorization` header to an allowlist of four fal endpoints and never falls back to a server key. A small provider layer builds the prompt, uploads the person photo (re-encoded to drop metadata) and any owned-item photos, sends crawled product images as URLs, and returns one dressed image; a second, separately priced step turns it into a GLB shown in a React Three Fiber viewport.

**Tech Stack:** Next.js 16.5, React 19.3, `@fal-ai/client` 1.11, `@fal-ai/server-proxy` 1.3, Web Crypto (PBKDF2 + AES-GCM), `three`, `@react-three/fiber` 9.8 (React below 19.4), `@react-three/drei` 10.7, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-stilindex-design.md` (section 9)

Plan C of four. It builds on plans A and B and reuses their helpers and conventions.

## Facts this plan rests on (checked 2026-12-05)

- **Full-look endpoints**, all taking `prompt` and `image_urls` and returning `images[].url`:
  - `fal-ai/bytedance/seedream/v4/edit`: up to 10 input images, $0.03 per image. Default.
  - `fal-ai/nano-banana-2/edit`: up to 14 reference images, $0.08 per image at 1K.
  - `fal-ai/nano-banana-pro/edit`: up to 14 reference images, $0.15 per image.
  - None has been run for this project; how well each keeps the face and renders shoes and bags is unknown.
- **3D:** `fal-ai/trellis-2`, input `image_url`, output `model_glb.url`, $0.30 at the default resolution 1024. Whether its CDN sends CORS headers is unknown.
- **Proxy:** `createRouteHandler` from `@fal-ai/server-proxy/nextjs` exports `GET`, `POST`, `PUT`. Options include `allowedEndpoints` (default: all), `allowedUrlPatterns` (default: `fal.run/**`, `queue.fal.run/**` and three `rest.fal.ai/storage/upload/...` paths), `allowUnauthorizedRequests` (default `true`), `isAuthenticated`, `resolveFalAuth` (default: the incoming `Authorization` header, **then `FAL_KEY` from the environment**). The target travels in `x-fal-target-url`. Overriding `allowedUrlPatterns` replaces the storage patterns as well.
- **Client:** with both `proxyUrl` and `credentials` set, the client sends `Authorization: Key <key>` to the proxy. `credentials` accepts a function. Storage uploads call `rest.fal.ai/storage/upload/initiate` through the proxy, then `PUT` the file straight to a signed URL.

## Global Constraints

- Everything from plans A and B still applies (English only, microcommits with explicit paths and no assistant attribution, work on `main`, loopback only, every route validates input, `{ "error": { "code", "message" } }` on failure, the cross-site guard in `proxy.ts` covers every route).
- **The user's key never reaches the server's disk, logs, environment or database.** It travels only in the `Authorization` header of a request to the local proxy route, which passes it to fal. The proxy route must never use `FAL_KEY`, even when it is set (it is set for the verification script).
- Stored keys are encrypted: PBKDF2-SHA-256 with 600 000 iterations and a random 16-byte salt, AES-GCM-256 with a random 12-byte IV. Plain keys go to `sessionStorage` only, never `localStorage`.
- Before any paid call, the studio states which service receives the photo and garment images, under whose account, the estimated cost of that step, and that the photo must be the user's own or used with that person's consent. The user ticks that they agree before the first run of a session.
- Photos are re-encoded in the browser before upload: metadata (location, camera) is dropped and the long side is capped at 2048 px.
- Try-on is not offered for looks containing sample products.
- No paid call is made while building or testing except in Task 8, after telling the user the exact calls and their cost and getting a yes.
- Before writing code against `@fal-ai/client`, `@fal-ai/server-proxy`, `@react-three/fiber` or `@react-three/drei`, read the installed package source or bundled docs and follow it over this plan; record any difference as a ruling.
- Retrieve and apply the Modern Web Guidance guides named in a task before building its UI.

## Review Focus

1. **The key leaking.** Into a URL, a log line, a server variable, plain `localStorage`, an error message shown to the user, or a request to anything other than the local proxy. And the proxy using `FAL_KEY` when a request arrives without one. (Tests in Tasks 1 and 2.)
2. **Vault trouble.** Wrong passphrase, a corrupted or hand-edited stored value, blocked storage, forgetting the key. Each gives a clear state, never a crash and never a silently wrong key. (Tests in Task 1.)
3. **Provider failures.** Invalid key, no credit, a safety rejection, a timeout, a retailer image the provider cannot fetch, an answer without an image. The studio names the step (and the piece, when one is at fault), keeps what earlier steps produced, and lets the user retry. (Tests in Task 3.)
4. **Awkward photos.** A HEIC or other format the browser cannot decode, a 30 MB photo, a very wide or very tall photo, a file that is not an image. Rejected with a message or resized; never sent as is. (Tests in Task 4; browser check in Task 9.)
5. **The 3D step failing.** The GLB will not load (CORS, a broken file) or WebGL is unavailable. The page keeps working, says what happened and offers the GLB as a download. (Tests in Task 7; browser check in Task 9.)

---

## File Structure

```
apps/web/
  app/api/fal/proxy/route.ts           the BYOK proxy
  app/studio/page.tsx                   the studio
  lib/tryon/key-vault.ts                session and encrypted key storage
  lib/tryon/prompt.ts                   the full-look prompt
  lib/tryon/endpoints.ts                endpoint list, prices, limits
  lib/tryon/provider.ts                 TryOnProvider type, TryOnError
  lib/tryon/fal-provider.ts             fal implementation, client injected
  lib/tryon/eligibility.ts              which looks can be tried on, and their pieces
  lib/tryon/images.ts                   photo checks and re-encoding
  components/tryon/KeyDrawer.tsx, useFalKey.ts
  components/tryon/Studio.tsx, ConsentNotice.tsx, StepStatus.tsx
  components/tryon/Viewport.tsx, Mannequin.tsx, GlbModel.tsx
  components/look/TryOnLink.tsx
scripts/verify-tryon.ts                 live check with FAL_KEY, run by hand
docs/tryon-status.md                    what was verified
```

---

### Task 1: Dependencies and the key vault

**Files:**
- Modify: `apps/web/package.json` (add `@fal-ai/client`, `@fal-ai/server-proxy`, `three`, `@react-three/fiber`, `@react-three/drei`, `@types/three`)
- Create: `apps/web/lib/tryon/key-vault.ts`
- Test: `apps/web/lib/tryon/key-vault.test.ts`

**Interfaces:**
- Produces:
  - `type KeyStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>`
  - `FAL_KEY_PATTERN` — a loose shape check (non-empty, 10–200 printable characters, no whitespace); fal does not document its key format, so this only catches pasted junk.
  - `saveSessionKey(storage: KeyStorage | null, key: string): void`, `readSessionKey(storage): string | null`
  - `encryptKey(key: string, passphrase: string): Promise<StoredVault>`; `decryptKey(vault: unknown, passphrase: string): Promise<string>` — throws `VaultError` with `code: 'wrong-passphrase' | 'corrupt'`
  - `type StoredVault = { v: 1; salt: string; iv: string; ciphertext: string }` (base64url fields)
  - `saveVault(storage, vault)`, `readVault(storage): StoredVault | 'corrupt' | null`, `forgetKey(session, local): void` (removes both)
  - Keys: `stilindex.fal.session` in `sessionStorage`, `stilindex.fal.vault` in `localStorage`.
- Every function tolerates `null` or throwing storage.

- [ ] **Step 1: Install the packages.** Check that `@react-three/fiber`'s React peer range accepts the installed React; if pnpm reports an unmet peer, stop and record a ruling before going on.
- [ ] **Step 2: Write the failing tests**

```ts
it('round-trips a key with the right passphrase', async () => {
  const vault = await encryptKey('fal-key-1234567890', 'correct horse');
  expect(vault).toMatchObject({ v: 1 });
  expect(JSON.stringify(vault)).not.toContain('fal-key-1234567890');
  expect(await decryptKey(vault, 'correct horse')).toBe('fal-key-1234567890');
});
it('uses a fresh salt and IV every time', async () => {
  const a = await encryptKey('k'.repeat(20), 'p'); const b = await encryptKey('k'.repeat(20), 'p');
  expect(a.salt).not.toBe(b.salt); expect(a.iv).not.toBe(b.iv); expect(a.ciphertext).not.toBe(b.ciphertext);
});
it('reports a wrong passphrase and a corrupted vault differently', async () => {
  const vault = await encryptKey('fal-key-1234567890', 'right');
  await expect(decryptKey(vault, 'wrong')).rejects.toMatchObject({ code: 'wrong-passphrase' });
  await expect(decryptKey({ ...vault, ciphertext: 'AAAA' }, 'right')).rejects.toMatchObject({ code: 'wrong-passphrase' });
  for (const bad of [null, 'x', { v: 2 }, { ...vault, salt: 123 }, { ...vault, iv: '' }])
    await expect(decryptKey(bad, 'right')).rejects.toMatchObject({ code: 'corrupt' });
});
it('keeps the plain key in session storage only', () => {
  const session = memoryStorage(); const local = memoryStorage();
  saveSessionKey(session, 'fal-key-1234567890');
  expect(readSessionKey(session)).toBe('fal-key-1234567890');
  expect(local.dump()).toEqual({});
  forgetKey(session, local);
  expect(readSessionKey(session)).toBeNull();
});
it('reads a hand-edited vault as corrupt, and missing or throwing storage as empty', () => {
  const local = memoryStorage({ 'stilindex.fal.vault': '{"v":1,"salt":5}' });
  expect(readVault(local)).toBe('corrupt');
  expect(readVault(null)).toBeNull();
  expect(readSessionKey(throwingStorage())).toBeNull();
  expect(() => saveSessionKey(throwingStorage(), 'fal-key-1234567890')).not.toThrow();
});
it('rejects pasted junk as a key', () => {
  for (const bad of ['', 'short', 'has space inside 1234', 'x'.repeat(201)]) expect(FAL_KEY_PATTERN.test(bad)).toBe(false);
});
```

`memoryStorage` and `throwingStorage` are small helpers in a test-only file.

- [ ] **Step 3: Run and see them fail.** **Step 4: Implement** with `globalThis.crypto.subtle`. **Step 5: Run the whole suite, typecheck, lint.**
- [ ] **Step 6: Commit** — `chore(web): add fal client, proxy and 3D packages`, `feat(web): keep the fal key in the session or encrypted with a passphrase`.

---

### Task 2: The BYOK proxy route

**Files:**
- Create: `apps/web/lib/tryon/endpoints.ts`, `apps/web/app/api/fal/proxy/route.ts`
- Test: `apps/web/app/api/fal/proxy/proxy.test.ts`

**Interfaces:**
- Produces in `endpoints.ts`:
  - `LOOK_ENDPOINTS` — the three full-look endpoints, each `{ id, label, maxInputImages, pricePerImageUSD }` with the values in "Facts" above; `DEFAULT_LOOK_ENDPOINT = 'fal-ai/bytedance/seedream/v4/edit'`.
  - `MODEL_ENDPOINT = { id: 'fal-ai/trellis-2', priceUSD: 0.30 }`.
  - `ALLOWED_ENDPOINTS: string[]` — the four ids.
- Produces the route: `export const { GET, POST, PUT } = createRouteHandler({ allowedEndpoints: ALLOWED_ENDPOINTS, allowUnauthorizedRequests: false, resolveFalAuth: … })`, where `resolveFalAuth` returns the incoming `Authorization` header only when it has the form `Key <token>` and the token passes `FAL_KEY_PATTERN`, and otherwise returns nothing. `allowedUrlPatterns` is left at its default so storage uploads keep working.

- [ ] **Step 1: Read the installed `@fal-ai/server-proxy` source** for the exact option types, how `allowedEndpoints` matches a queue URL such as `queue.fal.run/fal-ai/trellis-2/requests/<id>/status`, and what `resolveFalAuth` receives. Adjust the tests below to what the code really does and record any difference.
- [ ] **Step 2: Write the failing tests.** Call the exported handlers with `Request` objects; stub the global `fetch` with `vi.stubGlobal` so nothing reaches the network, and record what would have been sent.

```ts
const call = (method: 'GET' | 'POST', target: string, headers: Record<string, string> = {}, body?: unknown) =>
  (method === 'POST' ? POST : GET)(new Request('http://127.0.0.1:3000/api/fal/proxy', {
    method, headers: { 'x-fal-target-url': target, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
const KEY = 'Key user-key-1234567890';

it('forwards an allowed call with the user’s own key and nothing else of theirs', async () => {
  vi.stubEnv('FAL_KEY', 'server-key-must-not-be-used');
  const res = await call('POST', 'https://queue.fal.run/fal-ai/bytedance/seedream/v4/edit', { authorization: KEY, cookie: 'a=b' }, { prompt: 'x', image_urls: [] });
  expect(res.status).toBe(200);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ url: 'https://queue.fal.run/fal-ai/bytedance/seedream/v4/edit', authorization: KEY });
  expect(JSON.stringify(sent[0])).not.toContain('server-key-must-not-be-used');
  expect(sent[0].headers.cookie).toBeUndefined();
});
it('never falls back to the server key', async () => {
  vi.stubEnv('FAL_KEY', 'server-key-must-not-be-used');
  const res = await call('POST', 'https://queue.fal.run/fal-ai/bytedance/seedream/v4/edit', {}, { prompt: 'x', image_urls: [] });
  expect(res.status).toBeGreaterThanOrEqual(400);
  expect(sent).toEqual([]);
});
it('refuses endpoints outside the four, and hosts outside fal', async () => {
  for (const target of ['https://queue.fal.run/fal-ai/flux/dev', 'https://evil.example/fal-ai/trellis-2', 'http://queue.fal.run/fal-ai/trellis-2'])
    expect((await call('POST', target, { authorization: KEY }, {})).status).toBeGreaterThanOrEqual(400);
  expect(sent).toEqual([]);
});
it('refuses a malformed key header', async () => {
  for (const authorization of ['Bearer user-key-1234567890', 'Key ', 'Key has spaces in it', 'user-key-1234567890'])
    expect((await call('POST', 'https://queue.fal.run/fal-ai/trellis-2', { authorization }, {})).status).toBeGreaterThanOrEqual(400);
  expect(sent).toEqual([]);
});
it('lets status polling and storage initiation through', async () => {
  expect((await call('GET', 'https://queue.fal.run/fal-ai/trellis-2/requests/abc/status', { authorization: KEY })).status).toBe(200);
  expect((await call('POST', 'https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3', { authorization: KEY }, { content_type: 'image/jpeg', file_name: 'a.jpg' })).status).toBe(200);
});
it('is behind the cross-site guard', () =>
  expect(refusalFor({ method: 'POST', headers: new Headers({ host: '127.0.0.1:3000', origin: 'https://evil.example' }) })).toMatchObject({ code: 'cross_site' }));
```

- [ ] **Step 3: Run and see them fail.** **Step 4: Implement.** **Step 5: Run the whole suite, typecheck, lint, build.**
- [ ] **Step 6: Commit** — `feat(web): list the try-on endpoints and their prices`, `feat(web): proxy fal calls with the user's own key only`.

---

### Task 3: Prompt and provider

**Files:**
- Create: `apps/web/lib/tryon/prompt.ts`, `provider.ts`, `fal-provider.ts`
- Test: `apps/web/lib/tryon/prompt.test.ts`, `fal-provider.test.ts`

**Interfaces:**
- `buildLookPrompt(pieces: { category: Category; title: string }[]): string` — says that image 1 is the person and images 2… are the pieces in order, names each piece by its slot ("image 3 is the trousers"), asks to dress the person in exactly these items, keep face, body shape, skin tone, hair and pose unchanged, show the full body including the feet, and use a plain light background; never mentions brands or prices. Pieces are ordered top, outerwear, bottom, footwear, accessory.
- `provider.ts`:
  - `type ImageRef = { kind: 'url'; url: string } | { kind: 'blob'; blob: Blob; name: string }`
  - `type TryOnStep = 'upload' | 'look' | 'model'`
  - `class TryOnError extends Error { constructor(readonly step: TryOnStep, readonly code: 'unauthorized' | 'no-credit' | 'rejected' | 'unreachable-image' | 'timeout' | 'bad-answer' | 'network', message: string, readonly pieceTitle?: string) }`
  - `interface TryOnProvider { id: string; dressFullLook(input: { person: ImageRef; pieces: { image: ImageRef; category: Category; title: string }[]; endpoint: string; signal?: AbortSignal }): Promise<{ imageUrl: string }>; toModel(input: { imageUrl: string; signal?: AbortSignal }): Promise<{ glbUrl: string }>; estimateCostUSD(step: 'look' | 'model', endpoint?: string): number }`
- `createFalProvider(client: FalLike): TryOnProvider`, where `FalLike` is the small part of `@fal-ai/client` used: `storage.upload(blob): Promise<string>` and `subscribe(endpoint, { input, abortSignal? }): Promise<{ data: unknown }>`. Blobs are uploaded first (step `upload`), URLs pass through. Answers are validated: a look answer must hold `images[0].url` as https, a model answer `model_glb.url` as https; anything else is `bad-answer`. Errors are mapped: status 401/403 → `unauthorized` ("fal.ai did not accept the key."), 402 or a message about balance/credit → `no-credit`, a safety/content message or NSFW flag → `rejected`, a message that a URL could not be fetched or downloaded → `unreachable-image` naming the piece when the URL matches one, abort → `timeout`, anything else → `network`. No message ever contains the key.
- The look call sends `{ prompt, image_urls, num_images: 1, enable_safety_checker: true }` (the safety checker stays on). Inputs above the endpoint's `maxInputImages` are refused before any call.

- [ ] **Step 1: Read the installed `@fal-ai/client` types** for `subscribe`, `storage.upload` and the error class it throws (`ApiError`, `ValidationError`, or similar, with `status` and `body`), and map from those.
- [ ] **Step 2: Write the failing tests** with a fake `FalLike`: the prompt names every slot and the order matches `image_urls`; a person blob is uploaded once and its URL comes first; product URLs pass through untouched; an owned blob is uploaded; the answer URL is returned; each error kind above maps to its code (status 401, 402, a body mentioning "safety", "Failed to download image from https://img.example/3.jpg" naming that piece's title, an aborted signal, `{ images: [] }`); too many pieces refused without a call; an error thrown with the key in its message comes out without it; `estimateCostUSD('look', 'fal-ai/nano-banana-pro/edit')` is 0.15 and `estimateCostUSD('model')` is 0.30.
- [ ] **Step 3: Run and see them fail.** **Step 4: Implement.** **Step 5: Run the whole suite.**
- [ ] **Step 6: Commit** — `feat(web): build the full-look prompt`, `feat(web): add the fal try-on provider`.

---

### Task 4: Which looks can be tried on, and photo preparation

**Files:**
- Create: `apps/web/lib/tryon/eligibility.ts`, `apps/web/lib/tryon/images.ts`
- Test: `apps/web/lib/tryon/eligibility.test.ts`, `apps/web/lib/tryon/images.test.ts`

**Interfaces:**
- `tryOnPlan(look: OutfitLook): { ok: true; pieces: { category; title; image: { kind: 'product'; url: string } | { kind: 'owned'; id: string } }[] } | { ok: false; reason: 'sample' | 'empty' }` — refuses any look holding a sample product ("Try-on needs real products. Crawl a store first."), and a look with no pieces.
- `PHOTO_MAX_BYTES = 25 * 1024 * 1024`, `PHOTO_MAX_SIDE = 2048`, `ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']`.
- `checkPhoto(file: { type: string; size: number }): { ok: true } | { ok: false; message: string }` — HEIC/HEIF gets "This photo is in HEIC format. Export it as JPEG first."; other types, empty files and files over the limit get their own message.
- `fitWithin(width: number, height: number, maxSide: number): { width: number; height: number }` — keeps the aspect ratio, never enlarges, rounds to whole pixels, at least 1.
- `reencodePhoto(file: Blob): Promise<Blob>` — browser only: `createImageBitmap(file, { imageOrientation: 'from-image' })`, draw at `fitWithin` size on an `OffscreenCanvas` (or a canvas when unavailable), `convertToBlob({ type: 'image/jpeg', quality: 0.9 })`. Drawing to a canvas drops all metadata. A decode failure throws with "This photo could not be read."

- [ ] **Step 1: Write the failing tests** for `tryOnPlan` (crawled-only look ok with product URLs in slot order; owned piece becomes `{ kind: 'owned', id }`; one sample piece refuses the whole look; empty look refused), `checkPhoto` (HEIC by type `image/heic` and `image/heif`, a PDF, 0 bytes, 26 MB, a fine JPEG) and `fitWithin` (4000×3000 → 2048×1536, 3000×4000 → 1536×2048, 800×600 unchanged, 10000×10 → 2048×2, 1×1 unchanged). `reencodePhoto` is checked in the browser in Task 9.
- [ ] **Step 2: Run and see them fail.** **Step 3: Implement.** **Step 4: Run the whole suite.**
- [ ] **Step 5: Commit** — `feat(web): decide which looks can be tried on`, `feat(web): check and re-encode photos before upload`.

---

### Task 5: The key drawer

**Files:**
- Create: `apps/web/components/tryon/useFalKey.ts`, `apps/web/components/tryon/KeyDrawer.tsx`
- Modify: `apps/web/components/shell/Header.tsx` (a "Try-on key" button)

**Interfaces:**
- `useFalKey(): { state: 'none' | 'session' | 'locked' | 'unlocked'; key: string | null; save(key: string, remember: { passphrase: string } | null): Promise<void>; unlock(passphrase: string): Promise<'ok' | 'wrong-passphrase' | 'corrupt'>; forget(): void }` — a `useSyncExternalStore` store like the builder's, reading `stilindex.fal.session` and noticing `stilindex.fal.vault` (`locked` when a vault exists and the session holds no key).
- The drawer (shadcn `Sheet`, right side) shows the current state in words, a password-type key field with `autocomplete="off"`, "Remember on this device" with a passphrase field (at least 8 characters) and its confirmation, Save, Unlock (when locked), and "Forget key" with a confirm step. It states: "Your key stays in this browser. It is sent only to fal.ai, through this app running on your machine, when you start a try-on." It never shows the key back after saving (only `••••` plus the last 4 characters). Validation follows the forms guides: errors after leaving a field or on submit, tied to the field.

- [ ] **Step 1: Retrieve guides** — `forms`, `dialog`, `accessible-error-announcement`, `autofill-sign-in-form` (to keep password managers from saving the key: read what the guide says about `autocomplete` on secret fields that are not passwords).
- [ ] **Step 2: Implement the hook on top of Task 1's functions, then the drawer.**
- [ ] **Step 3: Typecheck, lint, build. Verify in a browser with the pane visible:** save a made-up key for the session; reload: still set; open a new tab of the app: not set (session storage is per tab) — record whether that is acceptable or whether the session key should be shared with `BroadcastChannel`; remember with a passphrase, reload, unlock with a wrong passphrase (message), then the right one; edit the stored vault by hand in devtools: "The saved key could not be read. Enter it again."; forget: everything gone from both storages. Check that the key appears in no network request.
- [ ] **Step 4: Commit** — `feat(web): add the fal key store`, `feat(web): add the try-on key drawer`.

---

### Task 6: The studio

**Files:**
- Create: `apps/web/app/studio/page.tsx`, `apps/web/components/tryon/Studio.tsx`, `ConsentNotice.tsx`, `StepStatus.tsx`, `apps/web/components/look/TryOnLink.tsx`
- Modify: `apps/web/app/look/page.tsx` (the Try-on link), `apps/web/lib/server/looks.ts` only if the studio needs a helper it lacks

**Interfaces:**
- `/studio?pieces=<ids>` resolves the look with `resolveLook`, runs `tryOnPlan`, and renders `<Studio>` with the plan and the look's title and total, or a page explaining why the look cannot be tried on, with a link back.
- `<TryOnLink look>` on the look page: a link to the studio, or a disabled button with the reason when `tryOnPlan` refuses.
- `<Studio>` steps, each shown by `<StepStatus>` as waiting / running / done / failed with its message:
  1. **Key:** if there is none, a prompt that opens the drawer.
  2. **Photo:** a file input (`accept` the three types), `checkPhoto`, `reencodePhoto`, a preview of the prepared photo, the prepared size in pixels and kilobytes. The photo stays in memory only.
  3. **Model choice:** the three full-look endpoints with their price per image; default Seedream.
  4. **Consent:** `<ConsentNotice>` says the photo and the pieces' images are sent to fal.ai under the user's own account, that the photo must be the user's own or used with that person's consent, and the cost of this step from `estimateCostUSD`; a checkbox the user ticks once per session.
  5. **Dress the look:** owned pieces' photos are fetched from `/api/owned/<id>/image`, re-encoded and uploaded; the provider is called; the result image is shown beside the original photo with the pieces listed between them, plus "Download image". Footwear and accessories are included.
  6. **View in 3D (optional):** a separate button stating its own cost; on success the viewport (Task 7) loads the GLB, with "Download 3D model".
- A failed step shows its `TryOnError` message (with the piece name when there is one), keeps every earlier result, and offers "Try again" for that step. A Cancel button aborts the running call.
- Under the result: "The image is generated, so fit, length and colour are an impression, not a measurement." Under the viewport: "The 3D model is reconstructed from one generated image. The back is inferred and it is not a cloth simulation."
- The fal client is configured once in the browser: `fal.config({ proxyUrl: '/api/fal/proxy', credentials: () => currentKey })` (suppress the client's "credentials exposed" warning only if the installed client offers an option for it).

- [ ] **Step 1: Retrieve guides** — `forms`, `progress`, `accessibility`, `optimize-image-priority`.
- [ ] **Step 2: Implement** with the provider created from the real client. Keep `Studio` a coordinator: steps as small components.
- [ ] **Step 3: Typecheck, lint, build. Verify in a browser with no key and with a made-up key**, using fal's real answers to a bad key to check the error path (this costs nothing): photo checks, HEIC message, a very large photo resized, consent required, the "fal.ai did not accept the key." message on step 5, retry, cancel, sample looks refused, a crawled Kappahl look accepted.
- [ ] **Step 4: Commit** — `feat(web): add the studio page and try-on link`, `feat(web): run the full-look try-on step by step`.

---

### Task 7: The 3D viewport

**Files:**
- Create: `apps/web/components/tryon/Viewport.tsx`, `Mannequin.tsx`, `GlbModel.tsx`
- Test: `apps/web/components/tryon/viewport-support.test.ts` (pure helpers only)

**Interfaces:**
- `<Viewport glbUrl={string | null} />`, loaded with `next/dynamic` and `ssr: false`. React Three Fiber `Canvas` with drei `OrbitControls` (rotate and zoom, damping, no pan below the floor), a ground shadow (`ContactShadows`), and a lighting toggle with three presets (studio, soft, dramatic) built from local lights only: no `Environment` preset, because those download HDR files from a CDN.
- With no GLB, `<Mannequin>`: a simple procedural figure from primitive meshes, so the controls can be tried.
- `<GlbModel url>` uses `useGLTF`, centres and scales the model to a fixed height, and sits inside an error boundary and `Suspense`. A load failure shows "The 3D model could not be loaded here." with the download link.
- `webglAvailable(): boolean` and `lightingPreset(name): LightSetup` are pure helpers, tested.
- Keyboard: the lighting toggle is a radio group; the canvas has a label and a visible hint ("Drag to turn, scroll to zoom"); with reduced motion, no auto-rotation and no damping animation.
- When WebGL is unavailable the viewport shows a message and the download link instead of the canvas.

- [ ] **Step 1: Read the installed `@react-three/fiber` and `@react-three/drei` docs** for `Canvas`, `OrbitControls`, `ContactShadows`, `useGLTF` and their React 19 notes.
- [ ] **Step 2: Write the failing tests** for `lightingPreset` (three named presets, each with at least one light and intensities above 0) and for `webglAvailable` with a fake canvas whose `getContext` returns `null`, throws, or returns an object.
- [ ] **Step 3: Implement.** **Step 4: Run the whole suite, typecheck, lint, build. Verify in a browser:** the mannequin renders, drag rotates, scroll zooms, lighting changes, a broken GLB URL shows the message without breaking the page.
- [ ] **Step 5: Commit** — `feat(web): add the 3D viewport with lighting presets`, `feat(web): load the generated 3D model with a fallback`.

---

### Task 8: Live verification with the user's key

**Files:**
- Create: `scripts/verify-tryon.ts`, `docs/tryon-status.md`
- Modify: root `package.json` (script `verify:tryon`: `tsx --env-file-if-exists=.env scripts/verify-tryon.ts`)

**Interfaces:**
- `scripts/verify-tryon.ts --photo <path> --pieces <ids> [--endpoint <id>] [--model]` reads `FAL_KEY` from the environment, opens the local database, resolves the pieces, and runs the same provider code as the studio with the real client configured directly with `credentials: FAL_KEY` (no proxy). It prints each step, its cost estimate, the result URLs and the time taken. It never prints the key.

- [ ] **Step 1: Ask the user before spending anything.** State: the photo to use (theirs to choose; ask for the path), the crawled pieces (a Kappahl look), and the calls with prices: one image per full-look endpoint (Seedream $0.03, Nano Banana 2 $0.08, Nano Banana Pro $0.15) and one Trellis 2 model ($0.30) on the best image, about $0.56 in total, charged to their fal.ai account. Go on only with a clear yes, and only with the calls they agree to.
- [ ] **Step 2: Run the script** for each agreed call. Look at each result image and record, per endpoint: whether the face and body are kept, whether every piece (shoes and bag included) appears and resembles its product photo, the time taken.
- [ ] **Step 3: Set `DEFAULT_LOOK_ENDPOINT`** to the best performer if it is not Seedream, as a ruling with the reason.
- [ ] **Step 4: Run the same look once through the studio in the browser** with the key entered in the drawer (one more paid call at the default endpoint's price, included in the ask in Step 1): check the request goes through `/api/fal/proxy`, the result shows, the 3D step loads or falls back to the download link, and record whether the GLB host allowed loading it in the browser.
- [ ] **Step 5: Write `docs/tryon-status.md`** with what was and was not verified, the comparison, and the costs actually spent.
- [ ] **Step 6: Commit** — `chore: add a script to verify try-on against fal.ai`, `docs: record what try-on was verified against`, and the default change if any.

If the user declines, skip Steps 2–4, keep Seedream as the default, and say in `docs/tryon-status.md` that no live call was made.

---

### Task 9: Final verification

- [ ] **Step 1:** `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm vitest run && pnpm --filter @stilindex/web build`, every command exits 0.
- [ ] **Step 2: Walk the Review Focus list in the browser.** (1) Search every request in the network panel and both storages for the key: only the `Authorization` header of `/api/fal/proxy` calls holds it. Restart the dev server with `FAL_KEY` set and confirm a studio run without a key in the drawer fails instead of using it. (2) Wrong passphrase, corrupted vault, forget. (3) A bad key, cancel mid-call, retry. (4) A HEIC file, a 30 MB photo, a panorama, a text file renamed `.jpg`. (5) A broken GLB URL and, if the browser allows it, WebGL turned off.
- [ ] **Step 3: Accessibility and layout.** Keyboard through the drawer, studio and viewport controls; 375 px, 768 px and 1440 px with no horizontal page scroll; no console errors.
- [ ] **Step 4: Commit fixes one per concern** and report what was and was not verified.
