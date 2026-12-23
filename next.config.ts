import type { NextConfig } from 'next';

/**
 * The console is a static export (SDD 6.1, ADR-14): no Node server, no
 * middleware, no server actions. A static export cannot send headers, so the
 * security headers (CSP, HSTS, frame-ancestors; src/lib/security-headers.ts)
 * are written next to the pages after the build, for the host to serve.
 */
const nextConfig: NextConfig = {
  output: 'export',
  // `/societies/` → `/societies/index.html`, which any static host serves without rewrites.
  trailingSlash: true,
  typedRoutes: true,
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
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
