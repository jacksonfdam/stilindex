/**
 * Runs the studio's try-on code against fal.ai from the command line, to
 * check it with a real key. Every call is charged to that key's account,
 * so the script prints the plan and its expected cost before anything runs.
 *
 *   pnpm verify:tryon --photo me.jpg --pieces kappahl:943118,kappahl:371393 [--endpoint <id>]... [--model]
 *
 * The key is read from FAL_KEY (the repository's .env) and is never printed.
 * The photo is sent as it is: unlike the studio, this script does not strip
 * location or camera data from it.
 */
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createFalClient } from '@fal-ai/client';
import { getContext } from '../lib/server/context';
import { resolveLook } from '../lib/server/looks';
import { tryOnPlan } from '../lib/tryon/eligibility';
import { lookEndpoint, MODEL_ENDPOINT } from '../lib/tryon/endpoints';
import { createFalProvider, type FalLike } from '../lib/tryon/fal-provider';
import { checkPhoto } from '../lib/tryon/images';
import { TryOnError, type LookPieceInput } from '../lib/tryon/provider';
import { parseVerifyArgs, plannedCostUSD, redactKey } from './verify-args';

const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.heic': 'image/heic' };

const key = process.env.FAL_KEY;
const say = (text: string) => console.log(redactKey(text, key));
const fail = (text: string): never => {
  console.error(redactKey(text, key));
  process.exit(1);
};
const seconds = (start: number) => `${((performance.now() - start) / 1000).toFixed(1)} s`;

async function main(): Promise<void> {
  const parsed = parseVerifyArgs(process.argv.slice(2));
  if (!parsed.ok) return fail(parsed.message);
  const { args } = parsed;
  if (!key) return fail('FAL_KEY is not set. Add it to the .env file at the root of the repository.');

  const { look, missing } = resolveLook(args.pieces, getContext());
  if (missing.length > 0) return fail(`These pieces are not in the local catalog: ${missing.join(', ')}`);
  if (!look) return fail('None of the pieces could be found.');
  const plan = tryOnPlan(look);
  if (!plan.ok) return fail(plan.reason === 'sample' ? 'Sample pieces cannot be tried on. Crawl a store first.' : 'The look is empty.');
  const pieces: LookPieceInput[] = [];
  for (const piece of plan.pieces) {
    if (piece.image.kind !== 'product') return fail(`"${piece.title}" is a piece you own; this script only takes crawled products.`);
    pieces.push({ category: piece.category, title: piece.title, image: { kind: 'url', url: piece.image.url } });
  }

  const type = TYPES[extname(args.photo).toLowerCase()] ?? 'application/octet-stream';
  const bytes = await readFile(args.photo).catch(() => fail(`Could not read the photo at ${args.photo}.`));
  const check = checkPhoto({ type, size: bytes.byteLength });
  if (!check.ok) return fail(check.message);

  say(`Look: ${pieces.map((piece) => `${piece.category} "${piece.title}"`).join(', ')}`);
  say(`Calls: ${args.endpoints.map((id) => `${lookEndpoint(id)!.label} $${lookEndpoint(id)!.pricePerImageUSD.toFixed(2)}`).join(', ')}${args.model ? `, ${MODEL_ENDPOINT.label} $${MODEL_ENDPOINT.priceUSD.toFixed(2)}` : ''}`);
  say(`Expected cost: about $${plannedCostUSD(args).toFixed(2)}, charged to the FAL_KEY account.\n`);

  const client = createFalClient({ credentials: key });
  const provider = createFalProvider(client as unknown as FalLike);
  const person = { kind: 'blob' as const, blob: new Blob([new Uint8Array(bytes)], { type }), name: 'person' };
  const images: { endpoint: string; url: string }[] = [];

  for (const endpoint of args.endpoints) {
    const start = performance.now();
    try {
      const { imageUrl } = await provider.dressFullLook({ person, pieces, endpoint });
      images.push({ endpoint, url: imageUrl });
      say(`${lookEndpoint(endpoint)!.label}: ${imageUrl} (${seconds(start)})`);
    } catch (error) {
      say(`${lookEndpoint(endpoint)!.label} failed after ${seconds(start)}: ${describe(error)}`);
    }
  }

  if (args.model) {
    const source = images[0];
    if (!source) return fail(`${MODEL_ENDPOINT.label} skipped: no image was made.`);
    const start = performance.now();
    try {
      const { glbUrl } = await provider.toModel({ image: { kind: 'url', url: source.url } });
      say(`${MODEL_ENDPOINT.label} from ${lookEndpoint(source.endpoint)!.label}: ${glbUrl} (${seconds(start)})`);
    } catch (error) {
      say(`${MODEL_ENDPOINT.label} failed after ${seconds(start)}: ${describe(error)}`);
    }
  }
}

function describe(error: unknown): string {
  if (error instanceof TryOnError) return `${error.code}: ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}

main().catch((error: unknown) => fail(describe(error)));
