/** The settings the worker reads from the environment (usually `.env`). Everything else is ignored. */
const KNOWN = [
  'STILINDEX_DATA_DIR',
  'STILINDEX_CRAWL_DELAY_MS',
  'STILINDEX_SAVE_PAGES',
  'AGENT_BROWSER_EXECUTABLE_PATH',
  'OBSCURA_BIN',
  'UV_BIN',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_API_TOKEN',
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GOOGLE_API_KEY',
] as const;

export type SettingName = (typeof KNOWN)[number];

export interface WorkerEnv {
  /** Known settings that are set and well-formed. */
  values: Partial<Record<SettingName, string>>;
  /** Problems found, naming the setting but never its value. */
  warnings: string[];
}

/**
 * Picks the worker's settings out of the environment. Only known names are
 * kept, so unrelated secrets in the environment never travel further.
 */
export function readEnv(env: Record<string, string | undefined>): WorkerEnv {
  const values: WorkerEnv['values'] = {};
  const warnings: string[] = [];

  for (const name of KNOWN) {
    const value = env[name]?.trim();
    if (value) values[name] = value;
  }

  const delay = values.STILINDEX_CRAWL_DELAY_MS;
  if (delay !== undefined && !(Number.isFinite(Number(delay)) && Number(delay) >= 0)) {
    delete values.STILINDEX_CRAWL_DELAY_MS;
    warnings.push('STILINDEX_CRAWL_DELAY_MS is not a number of milliseconds; using the default pause.');
  }
  // Page saving is on only for a clear yes, and then always reads "1".
  const savePages = values.STILINDEX_SAVE_PAGES?.toLowerCase();
  if (savePages !== undefined) {
    delete values.STILINDEX_SAVE_PAGES;
    if (savePages === '1' || savePages === 'true') values.STILINDEX_SAVE_PAGES = '1';
    else if (savePages !== '0' && savePages !== 'false') {
      warnings.push('STILINDEX_SAVE_PAGES must be 1 or 0; pages are not saved.');
    }
  }
  if (Boolean(values.CLOUDFLARE_ACCOUNT_ID) !== Boolean(values.CLOUDFLARE_API_TOKEN)) {
    warnings.push('Cloudflare needs both CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN; only one is set.');
  }
  return { values, warnings };
}
