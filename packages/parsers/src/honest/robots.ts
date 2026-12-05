/**
 * A small robots.txt reader: the rules for `User-agent: *`, with `*` and `$`
 * in paths, the longest matching rule winning and Allow winning a tie.
 * STILINDEX does not claim to be any named bot, so only the wildcard group applies.
 */

interface Rule {
  allow: boolean;
  /** The rule's path as written, used for its length. */
  path: string;
  pattern: RegExp;
}

export interface RobotsRules {
  rules: Rule[];
  crawlDelayMs: number | null;
}

function toPattern(path: string): RegExp {
  const anchored = path.endsWith('$');
  const body = (anchored ? path.slice(0, -1) : path)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}

/** Reads the wildcard group out of a robots.txt. Anything it cannot read is skipped. */
export function parseRobots(text: string): RobotsRules {
  const result: RobotsRules = { rules: [], crawlDelayMs: null };
  let agents: string[] = [];
  let lastWasAgent = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === 'user-agent') {
      agents = lastWasAgent ? [...agents, value.toLowerCase()] : [value.toLowerCase()];
      lastWasAgent = true;
      continue;
    }
    if (field === 'allow' || field === 'disallow' || field === 'crawl-delay') lastWasAgent = false;
    if (!agents.includes('*')) continue;

    if ((field === 'allow' || field === 'disallow') && value !== '') {
      result.rules.push({ allow: field === 'allow', path: value, pattern: toPattern(value) });
    } else if (field === 'crawl-delay') {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) result.crawlDelayMs = Math.round(seconds * 1000);
    }
  }
  return result;
}

/** Whether the wildcard group lets a path (with its query string) be fetched. */
export function isAllowedByRobots(rules: RobotsRules, pathAndQuery: string): boolean {
  let best: Rule | null = null;
  for (const rule of rules.rules) {
    if (!rule.pattern.test(pathAndQuery)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) {
      best = rule;
    }
  }
  return best ? best.allow : true;
}

export const crawlDelayMs = (rules: RobotsRules): number | null => rules.crawlDelayMs;
