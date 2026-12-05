import { expect, it } from 'vitest';
import { assertAllowedUrl } from './allowlist';

it('returns the parsed URL for https on the store’s own host', () => {
  expect(assertAllowedUrl('hm', 'https://www2.hm.com/sv_se/herr/produkter/jeans.html').pathname).toBe('/sv_se/herr/produkter/jeans.html');
  expect(assertAllowedUrl('carlings', 'https://carlings.com/se').host).toBe('carlings.com');
});

it.each([
  'http://www2.hm.com/x',
  'https://www2.hm.com.evil.example/x',
  'https://evil.example/?u=www2.hm.com',
  'https://user:pass@www2.hm.com/x',
  'https://www2.hm.com:8443/x',
  'javascript:alert(1)',
  'file:///etc/passwd',
  'https://127.0.0.1/x',
  'not a url',
  '',
])('refuses %s', (url) => {
  expect(() => assertAllowedUrl('hm', url)).toThrow();
});

it('refuses another store’s host', () => {
  expect(() => assertAllowedUrl('kappahl', 'https://www2.hm.com/x')).toThrow();
});
