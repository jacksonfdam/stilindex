import { describe, expect, it, vi } from 'vitest';
import { createOllama } from './ollama';

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

describe('createOllama', () => {
  it('sends the photo and model and returns the response text', async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => jsonResponse({ response: '{"ok":true}' }));
    const ollama = createOllama({ fetch: fetch as unknown as typeof globalThis.fetch, model: 'llama3.2-vision' });

    const text = await ollama.analyze('BASE64DATA');

    expect(text).toBe('{"ok":true}');
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toContain('/api/generate');
    const sent = JSON.parse((init as RequestInit).body as string);
    expect(sent.model).toBe('llama3.2-vision');
    expect(sent.images).toEqual(['BASE64DATA']);
    expect(sent.stream).toBe(false);
    expect(sent.format).toBe('json');
  });

  it('lists the installed model names', async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({ models: [{ name: 'llama3.2-vision:latest' }, { name: 'llava' }] }),
    );
    const ollama = createOllama({ fetch: fetch as unknown as typeof globalThis.fetch });

    expect(await ollama.listModels()).toEqual(['llama3.2-vision:latest', 'llava']);
    expect(String(fetch.mock.calls[0]![0])).toContain('/api/tags');
  });
});
