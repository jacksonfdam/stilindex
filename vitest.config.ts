import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/web', 'apps/worker', 'apps/landing', { test: { name: 'scripts', include: ['scripts/**/*.test.ts'] } }],
  },
});
