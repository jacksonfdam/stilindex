import { describe, expect, it } from 'vitest';
import { formatBackendReport } from './report';

describe('formatBackendReport', () => {
  it('lists available backends with their version and unavailable ones with what to do', () => {
    const text = formatBackendReport([
      { id: 'agent-browser', available: true, reason: '', version: '0.45.0' },
      { id: 'obscura', available: false, reason: 'Not installed. See docs/configuration.md.', version: null },
    ]);
    expect(text).toBe(
      'Crawl backends:\n' +
        '  ✓ agent-browser 0.45.0\n' +
        '  ✗ obscura: Not installed. See docs/configuration.md.',
    );
  });

  it('says plainly when no backend is available', () => {
    expect(formatBackendReport([{ id: 'cloudflare', available: false, reason: 'No credentials.', version: null }])).toContain(
      'No crawl backend is available yet. The app works on sample looks; crawling needs one of the backends above.',
    );
  });
});
