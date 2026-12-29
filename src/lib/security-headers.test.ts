import { headersFile, securityHeaders, serveConfig, STORE_ORIGIN } from './security-headers';

const FILES = 'https://school-files.bravynix.example';

const byKey = (apiBaseUrl: string, filesBaseUrl?: string) =>
  Object.fromEntries(securityHeaders(apiBaseUrl, filesBaseUrl).map(({ key, value }) => [key, value]));

describe('securityHeaders (SDD 13.1)', () => {
  it('lets a production page reach only itself, the API, the store and file addresses, and never be framed', () => {
    const headers = byKey('https://api.bravynix.example/v1', `${FILES}/`);
    const policy = headers['Content-Security-Policy']!.split('; ');
    expect(policy).toEqual([
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: https://school-files.bravynix.example ${STORE_ORIGIN}`,
      `frame-src blob: ${STORE_ORIGIN}`,
      "font-src 'self'",
      `connect-src 'self' https://api.bravynix.example ${STORE_ORIGIN}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      'upgrade-insecure-requests',
    ]);
    expect(headers).toMatchObject({
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
    });
    expect(headers['Permissions-Policy']).toContain('camera=()');
  });

  it('keeps a local build on HTTP: no HSTS and no upgrade of the local API', () => {
    const headers = byKey('http://localhost:3000/v1');
    expect(headers['Strict-Transport-Security']).toBeUndefined();
    expect(headers['Content-Security-Policy']).not.toContain('upgrade-insecure-requests');
    expect(headers['Content-Security-Policy']).toContain(
      `connect-src 'self' http://localhost:3000 ${STORE_ORIGIN}`,
    );
    expect(headers['Content-Security-Policy']).toContain(
      "img-src 'self' data: blob: http://localhost:3000 https:",
    );
    expect(headers['Content-Security-Policy']).toContain(
      `frame-src blob: http://localhost:3000 ${STORE_ORIGIN};`,
    );
  });

  it('refuses a deployed build that does not name the public file address', () => {
    expect(() => securityHeaders('https://api.bravynix.example/v1')).toThrow(/NEXT_PUBLIC_FILES_BASE_URL/);
  });

  it('writes the list for the host and for the local server', () => {
    const headers = securityHeaders('https://api.bravynix.example/v1', FILES);
    const file = headersFile(headers).split('\n');
    expect(file[0]).toBe('/*');
    expect(file).toContain('  X-Frame-Options: DENY');
    expect(file).toHaveLength(headers.length + 2);
    expect(JSON.parse(serveConfig(headers))).toEqual({ headers: [{ source: '**', headers }] });
  });
});
