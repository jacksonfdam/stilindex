import { expect, it } from 'vitest';
import { readEnv } from './env';

it('keeps the settings it knows and nothing else', () => {
  const { values, warnings } = readEnv({
    STILINDEX_CRAWL_DELAY_MS: '5000', CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok', OPENAI_API_KEY: 'sk', HOME: '/Users/x', AWS_SECRET_ACCESS_KEY: 'nope',
  });
  expect(values).toEqual({ STILINDEX_CRAWL_DELAY_MS: '5000', CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok', OPENAI_API_KEY: 'sk' });
  expect(warnings).toEqual([]);
});

it('drops a malformed value and warns by name, never by value', () => {
  const { values, warnings } = readEnv({ STILINDEX_CRAWL_DELAY_MS: 'fast-secret-value', CLOUDFLARE_ACCOUNT_ID: 'acc' });
  expect(values.STILINDEX_CRAWL_DELAY_MS).toBeUndefined();
  expect(warnings).toHaveLength(2);
  expect(warnings.join(' ')).toContain('STILINDEX_CRAWL_DELAY_MS');
  expect(warnings.join(' ')).toContain('CLOUDFLARE_API_TOKEN');
  expect(warnings.join(' ')).not.toContain('fast-secret-value');
});

it('treats empty values as not set', () => {
  expect(readEnv({ OPENAI_API_KEY: '', OBSCURA_BIN: '  ' }).values).toEqual({});
});
