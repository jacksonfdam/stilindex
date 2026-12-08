import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { fetchStoreImage, guardedLookup, ImageFetchError, isPublicAddress, type Get, type GetResponse } from './fetch-image';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

const answer = (status: number, body: Buffer = Buffer.alloc(0), headers: Record<string, string> = {}): GetResponse => ({
  status,
  headers,
  body: Readable.from([body]),
});

/** A transport that answers from a table of URLs and records what it was asked. */
function transport(table: Record<string, GetResponse>) {
  const seen: { url: string; headers: Record<string, string> }[] = [];
  const get: Get = async (url, options) => {
    seen.push({ url, headers: options.headers });
    const response = table[url];
    if (!response) throw new Error(`unexpected ${url}`);
    return response;
  };
  return { get, seen };
}

const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ImageFetchError);
  return (error as ImageFetchError).code;
};

describe('isPublicAddress', () => {
  it('refuses loopback, private, link-local and other special addresses', () => {
    for (const address of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1']) {
      expect(isPublicAddress(address), address).toBe(false);
    }
  });

  it('accepts public addresses', () => {
    expect(isPublicAddress('151.101.1.1')).toBe(true);
    expect(isPublicAddress('2a04:4e42::1')).toBe(true);
  });
});

describe('guardedLookup', () => {
  it('fails a host that resolves to this machine', async () => {
    const lookup = guardedLookup(((_host: string, _options: unknown, callback: (error: Error | null, addresses: { address: string; family: number }[]) => void) =>
      callback(null, [{ address: '127.0.0.1', family: 4 }])) as never);
    const error = await new Promise<NodeJS.ErrnoException | null>((resolve) => lookup('image.store.test', {}, (caught) => resolve(caught)));
    expect(error).toBeInstanceOf(ImageFetchError);
    expect((error as unknown as ImageFetchError).code).toBe('private-address');
  });

  it('passes a public address on in the shape asked for', async () => {
    const lookup = guardedLookup(((_host: string, _options: unknown, callback: (error: Error | null, addresses: { address: string; family: number }[]) => void) =>
      callback(null, [{ address: '151.101.1.1', family: 4 }])) as never);
    const single = await new Promise((resolve) => lookup('image.store.test', {}, (_error, address, family) => resolve([address, family])));
    expect(single).toEqual(['151.101.1.1', 4]);
    const all = await new Promise((resolve) => lookup('image.store.test', { all: true }, (_error, addresses) => resolve(addresses)));
    expect(all).toEqual([{ address: '151.101.1.1', family: 4 }]);
  });
});

describe('fetchStoreImage', () => {
  it('returns the picture and its real type', async () => {
    const { get } = transport({ 'https://img.store.test/a.jpg': answer(200, JPEG, { 'content-type': 'image/jpeg' }) });
    expect(await fetchStoreImage('https://img.store.test/a.jpg', { get })).toEqual({ bytes: new Uint8Array(JPEG), type: 'image/jpeg' });
  });

  it('refuses plain http without making a request', async () => {
    const { get, seen } = transport({});
    expect(await codeOf(fetchStoreImage('http://img.store.test/a.jpg', { get }))).toBe('not-https');
    expect(seen).toHaveLength(0);
  });

  // Node skips the lookup for an IP-literal host, so the guarded lookup alone cannot catch these.
  it('refuses an address on this machine or its network written as an IP', async () => {
    for (const url of ['https://127.0.0.1/a.jpg', 'https://192.168.1.10:8443/a.jpg', 'https://[::1]/a.jpg', 'https://169.254.169.254/latest']) {
      const { get, seen } = transport({});
      expect(await codeOf(fetchStoreImage(url, { get })), url).toBe('private-address');
      expect(seen).toHaveLength(0);
    }
  });

  it('refuses a redirect to an IP on this machine', async () => {
    const { get } = transport({ 'https://img.store.test/a.jpg': answer(302, undefined, { location: 'https://127.0.0.1/b.jpg' }) });
    expect(await codeOf(fetchStoreImage('https://img.store.test/a.jpg', { get }))).toBe('private-address');
  });

  it('still downloads from a public IP', async () => {
    const { get } = transport({ 'https://151.101.1.1/a.jpg': answer(200, JPEG) });
    expect((await fetchStoreImage('https://151.101.1.1/a.jpg', { get })).type).toBe('image/jpeg');
  });

  it('connects through the guarded lookup', async () => {
    let lookupGiven: unknown;
    const get: Get = async (_url, options) => {
      lookupGiven = options.lookup;
      return answer(200, JPEG);
    };
    await fetchStoreImage('https://img.store.test/a.jpg', { get });
    expect(typeof lookupGiven).toBe('function');
  });

  it('refuses a redirect to plain http', async () => {
    const { get } = transport({ 'https://img.store.test/a.jpg': answer(302, undefined, { location: 'http://img.store.test/b.jpg' }) });
    expect(await codeOf(fetchStoreImage('https://img.store.test/a.jpg', { get }))).toBe('not-https');
  });

  it('follows up to three redirects and no more', async () => {
    const hop = (to: string) => answer(301, undefined, { location: to });
    const three = transport({
      'https://s.test/0': hop('/1'),
      'https://s.test/1': hop('/2'),
      'https://s.test/2': hop('https://s.test/3'),
      'https://s.test/3': answer(200, JPEG),
    });
    expect((await fetchStoreImage('https://s.test/0', { get: three.get })).type).toBe('image/jpeg');

    const four = transport({
      'https://s.test/0': hop('/1'),
      'https://s.test/1': hop('/2'),
      'https://s.test/2': hop('/3'),
      'https://s.test/3': hop('/4'),
      'https://s.test/4': answer(200, JPEG),
    });
    expect(await codeOf(fetchStoreImage('https://s.test/0', { get: four.get }))).toBe('too-many-redirects');
  });

  it('stops reading a picture larger than the limit', async () => {
    const big = Buffer.concat([JPEG, Buffer.alloc(2000)]);
    const { get } = transport({ 'https://s.test/big.jpg': answer(200, big) });
    expect(await codeOf(fetchStoreImage('https://s.test/big.jpg', { get, maxBytes: 1000 }))).toBe('too-large');
  });

  it('refuses a picture that announces a size over the limit', async () => {
    const { get } = transport({ 'https://s.test/big.jpg': answer(200, JPEG, { 'content-length': '16000000' }) });
    expect(await codeOf(fetchStoreImage('https://s.test/big.jpg', { get }))).toBe('too-large');
  });

  it('refuses text that claims to be an image', async () => {
    const { get } = transport({ 'https://s.test/a.jpg': answer(200, Buffer.from('<html>'), { 'content-type': 'image/jpeg' }) });
    expect(await codeOf(fetchStoreImage('https://s.test/a.jpg', { get }))).toBe('not-image');
  });

  it('reports a refusal by the store with its status', async () => {
    const { get } = transport({ 'https://s.test/a.jpg': answer(403) });
    const error = await fetchStoreImage('https://s.test/a.jpg', { get }).catch((caught: unknown) => caught);
    expect((error as ImageFetchError).code).toBe('http');
    expect((error as ImageFetchError).message).toContain('403');
  });

  it('does not pretend to be a browser', async () => {
    const { get, seen } = transport({ 'https://s.test/a.jpg': answer(200, JPEG) });
    await fetchStoreImage('https://s.test/a.jpg', { get });
    expect(seen[0]?.headers['user-agent']).toBe('STILINDEX (local try-on)');
  });
});
