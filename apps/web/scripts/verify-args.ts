import { DEFAULT_LOOK_ENDPOINT, LOOK_ENDPOINTS, MODEL_ENDPOINT, lookEndpoint } from '../lib/tryon/endpoints';

export interface VerifyArgs {
  photo: string;
  pieces: string[];
  endpoints: string[];
  model: boolean;
}

export type ParsedArgs = { ok: true; args: VerifyArgs } | { ok: false; message: string };

export const USAGE =
  'Usage: pnpm verify:tryon --photo <path> --pieces <id,id,...> [--endpoint <id>]... [--model]\n' +
  `Endpoints: ${LOOK_ENDPOINTS.map((endpoint) => endpoint.id).join(', ')}`;

/** Reads the script's flags. Anything it does not know is refused, so a typo never runs a paid call. */
export function parseVerifyArgs(argv: string[]): ParsedArgs {
  let photo: string | undefined;
  let pieces: string[] = [];
  const endpoints: string[] = [];
  let model = false;

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (flag === '--model') {
      model = true;
      continue;
    }
    if (flag !== '--photo' && flag !== '--pieces' && flag !== '--endpoint') {
      return { ok: false, message: `Unknown option ${flag}.\n${USAGE}` };
    }
    if (value === undefined || value.startsWith('--')) return { ok: false, message: `${flag} needs a value.\n${USAGE}` };
    index += 1;
    if (flag === '--photo') photo = value;
    else if (flag === '--pieces') pieces = value.split(',').map((id) => id.trim()).filter(Boolean);
    else if (!lookEndpoint(value)) return { ok: false, message: `${value} is not an endpoint the app uses.\n${USAGE}` };
    else endpoints.push(value);
  }

  if (!photo) return { ok: false, message: `--photo is required.\n${USAGE}` };
  if (pieces.length === 0) return { ok: false, message: `--pieces is required.\n${USAGE}` };
  return { ok: true, args: { photo, pieces, endpoints: endpoints.length > 0 ? endpoints : [DEFAULT_LOOK_ENDPOINT], model } };
}

/** What the planned run is expected to cost, in US dollars: one image per endpoint, plus the 3D model when asked. */
export function plannedCostUSD(args: VerifyArgs): number {
  const images = args.endpoints.reduce((sum, id) => sum + (lookEndpoint(id)?.pricePerImageUSD ?? 0), 0);
  return images + (args.model ? MODEL_ENDPOINT.priceUSD : 0);
}

/** Removes the key from text before it is printed. */
export function redactKey(text: string, key: string | undefined): string {
  return key ? text.split(key).join('[key]') : text;
}
