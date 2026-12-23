// After `next build`: writes the console's security headers (src/lib/security-headers.ts, SDD 13.1) next to the
// pages in out/, as `_headers` for the host and `serve.json` for `npm start` and the Playwright checks. Reads the
// same NEXT_PUBLIC_API_BASE_URL the build used; a build without one has already failed in src/lib/env.ts.
import { writeFileSync } from 'node:fs';
import { headersFile, securityHeaders, serveConfig } from '../src/lib/security-headers.ts';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
if (!apiBaseUrl) {
  console.error('NEXT_PUBLIC_API_BASE_URL is not set: the headers need the API address');
  process.exit(1);
}
const headers = securityHeaders(apiBaseUrl);
writeFileSync('out/_headers', headersFile(headers));
writeFileSync('out/serve.json', serveConfig(headers));
console.log(`Wrote out/_headers and out/serve.json (${headers.length} headers)`);
