import type { NextConfig } from 'next';

// A single static page: exported to plain files that Vercel (or any host) can serve.
const nextConfig: NextConfig = {
  output: 'export',
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
