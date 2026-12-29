/**
 * The response headers every page of the console is served with (SDD 13.1). The console is a static export, so
 * Next.js cannot send headers itself (`headers()` needs a server): `scripts/write-headers.mjs` writes this list next
 * to the pages after each build, for the host and for the local server.
 *
 * The policy follows the Next.js guide for pages without nonces (`content-security-policy.md`, "Without Nonces"):
 * statically exported pages carry inline scripts that no nonce can mark, so scripts and styles need `'unsafe-inline'`.
 * What it still closes: no other site may frame the console, no plugin or `<base>` can be injected, forms post only
 * here, the page may call only itself, the API and the file store, and a deployed build loads pictures only from the
 * public file address and the store, and frames only the store. So injected code has no other address to send data to.
 *
 * Plain TypeScript with no imports, so Node runs it as it is from the build script.
 */

export interface SecurityHeader {
  key: string;
  value: string;
}

/**
 * The file store's signed links, to upload a file (FIL-01) and to read a private one (PLT-67): Cloudflare R2's S3
 * address, with or without the bucket in the host.
 */
export const STORE_ORIGIN = 'https://*.r2.cloudflarestorage.com';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Two years, the value browsers' preload lists ask for. */
const HSTS_SECONDS = 63_072_000;

/**
 * The headers for a build that calls `apiBaseUrl` and shows logos from `filesBaseUrl`, the backend's public file address
 * (`R2_PUBLIC_BASE_URL`). A deployed build must name it. A local build (an API on this machine, over HTTP) gets no
 * HTTPS-only header, which would break it, and takes pictures from its API's local file store or any https address,
 * and frames from that local file store or R2, because a developer's backend may use either.
 */
export function securityHeaders(apiBaseUrl: string, filesBaseUrl?: string): SecurityHeader[] {
  const api = new URL(apiBaseUrl);
  const local = LOCAL_HOSTS.has(api.hostname);
  if (!local && !filesBaseUrl) {
    throw new Error(
      'NEXT_PUBLIC_FILES_BASE_URL is required for a build that is not local: the public file address',
    );
  }
  const pictures = local ? `${api.origin} https:` : `${new URL(filesBaseUrl!).origin} ${STORE_ORIGIN}`;
  // A preview of a private PDF: from the store, and in a local build from the API's own file store too. `blob:` is a
  // PDF the page itself fetched, such as a sample fee receipt (FEE-18).
  const frames = local ? `blob: ${api.origin} ${STORE_ORIGIN}` : `blob: ${STORE_ORIGIN}`;
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    // Logos come from the public file address, and the preview of a private picture from the store (API design 15.1).
    `img-src 'self' data: blob: ${pictures}`,
    `frame-src ${frames}`,
    "font-src 'self'",
    `connect-src 'self' ${api.origin} ${STORE_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(local ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
  return [
    { key: 'Content-Security-Policy', value: policy },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'no-referrer' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ...(local
      ? []
      : [{ key: 'Strict-Transport-Security', value: `max-age=${HSTS_SECONDS}; includeSubDomains` }]),
  ];
}

/** The `_headers` file Cloudflare Pages and Netlify read: every path gets the list. */
export function headersFile(headers: SecurityHeader[]): string {
  return ['/*', ...headers.map(({ key, value }) => `  ${key}: ${value}`), ''].join('\n');
}

/** The `serve.json` of the `serve` package, which `npm start` and the Playwright checks use. */
export function serveConfig(headers: SecurityHeader[]): string {
  return `${JSON.stringify({ headers: [{ source: '**', headers }] }, null, 2)}\n`;
}
