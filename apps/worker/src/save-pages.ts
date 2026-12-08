import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserRunner, PageResult } from '@stilindex/parsers';
import type { Log } from './log';

/** Longest part of a file name taken from a page's address. */
const MAX_SLUG_LENGTH = 80;

/** A folder name for the host a page ended on. Only letters, digits, dots and dashes survive. */
function hostFolder(finalUrl: string): string {
  try {
    const host = new URL(finalUrl).host.toLowerCase().replace(/[^a-z0-9.-]/g, '-');
    return host.replace(/^\.+/, '') || 'unknown-host';
  } catch {
    return 'unknown-host';
  }
}

/** A file name for one page: when it was read, then its path and query, with nothing that could leave the folder. */
function fileName(page: PageResult): string {
  let address = '';
  try {
    const { pathname, search } = new URL(page.finalUrl);
    address = `${pathname}${search}`;
  } catch {
    // An unreadable address gets a name from the time alone.
  }
  const slug = address
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH);
  const time = page.fetchedAt.replace(/[^0-9TZ]/g, '-');
  return `${time}${slug ? `-${slug}` : ''}.html`;
}

/**
 * Wraps a backend so every page it reads is also written to `dir`, for
 * studying a store's layout when writing its parser. The crawl itself is
 * unchanged: it goes through the same rules and gets the same page back,
 * and a page that cannot be saved is logged, never a reason to stop.
 *
 * Each page lands in `<dir>/<host>/<time>-<path>.html`, and one line per
 * page in `<dir>/<host>/pages.jsonl` says where it came from.
 */
export function savePagesTo(runner: BrowserRunner, dir: string, log: Log): BrowserRunner {
  const { fetchHtml, extractStructured } = runner;
  const save = (page: PageResult): void => {
    try {
      const folder = join(dir, hostFolder(page.finalUrl));
      const file = fileName(page);
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, file), page.html);
      const entry = { file, url: page.url, finalUrl: page.finalUrl, status: page.status, runner: page.runner, fetchedAt: page.fetchedAt };
      appendFileSync(join(folder, 'pages.jsonl'), `${JSON.stringify(entry)}\n`);
    } catch (error) {
      log('warn', 'could not save a page', { url: page.finalUrl, reason: error instanceof Error ? error.message : String(error) });
    }
  };

  return {
    id: runner.id,
    capabilities: runner.capabilities,
    detect: () => runner.detect(),
    ...(fetchHtml && {
      fetchHtml: async (url, options) => {
        const page = await fetchHtml.call(runner, url, options);
        save(page);
        return page;
      },
    }),
    ...(extractStructured && {
      extractStructured: (url, schema, prompt, options) => extractStructured.call(runner, url, schema, prompt, options),
    }),
  };
}
