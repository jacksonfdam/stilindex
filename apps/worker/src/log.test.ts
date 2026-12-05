import { expect, it } from 'vitest';
import { createLogger } from './log';

it('writes one JSON line per message', () => {
  const lines: string[] = [];
  const log = createLogger((line) => void lines.push(line), () => new Date('2026-12-05T10:00:00.000Z'));
  log('info', 'crawl finished', { jobId: 'j1', storeId: 'hm', pages: 3, ok: true, runner: null });
  expect(lines).toHaveLength(1);
  expect(lines[0]!.endsWith('\n')).toBe(true);
  expect(JSON.parse(lines[0]!)).toEqual({
    time: '2026-12-05T10:00:00.000Z', level: 'info', message: 'crawl finished', jobId: 'j1', storeId: 'hm', pages: 3, ok: true, runner: null,
  });
});

it('never writes the value of a field that looks like a credential', () => {
  const lines: string[] = [];
  const log = createLogger((line) => void lines.push(line));
  log('warn', 'settings', { apiToken: 'tok-123', OPENAI_API_KEY: 'sk-abc', password: 'hunter2', clientSecret: 's3', storeId: 'hm' });
  const written = lines.join('');
  for (const secret of ['tok-123', 'sk-abc', 'hunter2', 's3']) expect(written).not.toContain(secret);
  expect(JSON.parse(lines[0]!)).toMatchObject({ apiToken: '[redacted]', OPENAI_API_KEY: '[redacted]', password: '[redacted]', clientSecret: '[redacted]', storeId: 'hm' });
});

it('cannot have its own fields overwritten', () => {
  const lines: string[] = [];
  const log = createLogger((line) => void lines.push(line), () => new Date('2026-12-05T10:00:00.000Z'));
  log('error', 'real message', { level: 'info', message: 'fake', time: 'never' });
  expect(JSON.parse(lines[0]!)).toMatchObject({ level: 'error', message: 'real message', time: '2026-12-05T10:00:00.000Z' });
});
