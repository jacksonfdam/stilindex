import { describe, expect, it } from 'vitest';
import { refusalFor } from './guard';

const request = (method: string, headers: Record<string, string>) => ({ method, headers: new Headers(headers) });

describe('refusalFor', () => {
  it.each(['127.0.0.1:3000', 'localhost:3000', '[::1]:3000', '127.0.0.1', 'LOCALHOST:8080', 'stilindex.test', 'stilindex.test:3110', 'app.stilindex.localhost:3000'])(
    'serves the local host %s',
    (host) => {
      expect(refusalFor(request('GET', { host }))).toBeNull();
    },
  );

  it.each(['evil.example', '127.0.0.1.evil.example:3000', 'localhost.evil.example', 'stilindex.test.evil.example:3000', 'testing.example', '192.168.0.30:3000', ''])(
    'refuses the host "%s", which a rebinding attack would use',
    (host) => {
      expect(refusalFor(request('GET', { host }))).toMatchObject({ status: 403, code: 'forbidden_host' });
    },
  );

  it('refuses a write that another website sent', () => {
    const headers = { host: '127.0.0.1:3000', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' };
    expect(refusalFor(request('POST', headers))).toMatchObject({ status: 403, code: 'cross_site' });
    expect(refusalFor(request('DELETE', headers))).toMatchObject({ status: 403, code: 'cross_site' });
    expect(refusalFor(request('PUT', { host: '127.0.0.1:3000', 'sec-fetch-site': 'same-site' }))).toMatchObject({ code: 'cross_site' });
  });

  it('refuses a write whose Origin is a different port or host, even without fetch metadata', () => {
    expect(refusalFor(request('POST', { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:8080' }))).toMatchObject({ code: 'cross_site' });
    expect(refusalFor(request('POST', { host: '127.0.0.1:3000', origin: 'null' }))).toMatchObject({ code: 'cross_site' });
  });

  it('allows the app’s own writes', () => {
    const headers = { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', 'sec-fetch-site': 'same-origin' };
    expect(refusalFor(request('POST', headers))).toBeNull();
  });

  it('allows a write from a local script that sends no browser headers', () => {
    expect(refusalFor(request('POST', { host: '127.0.0.1:3000' }))).toBeNull();
  });

  it('allows another site to link to a page', () => {
    expect(refusalFor(request('GET', { host: '127.0.0.1:3000', 'sec-fetch-site': 'cross-site' }))).toBeNull();
  });
});
