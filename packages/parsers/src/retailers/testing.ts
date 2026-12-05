import { readFileSync } from 'node:fs';
import type { PageResult } from '../types';

/** Loads a hand-written fixture page. Test helper only. */
export function fixturePage(name: string, url: string, edit: (html: string) => string = (html) => html): PageResult {
  const html = edit(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));
  return { url, finalUrl: url, status: 200, html, runner: 'agent-browser', fetchedAt: '2026-12-05T10:00:00.000Z' };
}

/** Removes every `<script …id="id"…>…</script>` block, to simulate a store dropping it. */
export const withoutScript = (id: string) => (html: string): string =>
  html.replace(new RegExp(`<script[^>]*id="${id}"[^>]*>[\\s\\S]*?</script>`, 'g'), '');

export const withoutInlineScripts = (html: string): string => html.replace(/<script>[\s\S]*?<\/script>/g, '');
