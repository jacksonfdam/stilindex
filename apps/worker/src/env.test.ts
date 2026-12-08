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

it('turns page saving on only for a clear yes, and warns about anything unclear', () => {
  expect(readEnv({ STILINDEX_SAVE_PAGES: '1' }).values.STILINDEX_SAVE_PAGES).toBe('1');
  expect(readEnv({ STILINDEX_SAVE_PAGES: 'true' }).values.STILINDEX_SAVE_PAGES).toBe('1');
  expect(readEnv({ STILINDEX_SAVE_PAGES: '0' }).values.STILINDEX_SAVE_PAGES).toBeUndefined();
  expect(readEnv({ STILINDEX_SAVE_PAGES: 'false' }).warnings).toEqual([]);

  const unclear = readEnv({ STILINDEX_SAVE_PAGES: 'maybe' });
  expect(unclear.values.STILINDEX_SAVE_PAGES).toBeUndefined();
  expect(unclear.warnings).toHaveLength(1);
  expect(unclear.warnings[0]).toContain('STILINDEX_SAVE_PAGES');
});

it('treats empty values as not set', () => {
  expect(readEnv({ OPENAI_API_KEY: '', OBSCURA_BIN: '  ' }).values).toEqual({});
});
