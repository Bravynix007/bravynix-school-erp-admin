import { describe, expect, it } from 'vitest';
import { ApiClient } from '@/lib/api/client';
import { exportPage, exportRun } from '@/test/exports';
import { fakeFetch, ok } from '@/test/fake-api';
import { createExportsApi } from './exports-api';

function setup(...replies: Parameters<typeof fakeFetch>) {
  const fetch = fakeFetch(...replies);
  const api = createExportsApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
  const call = (index: number) => {
    const [url, init] = fetch.mock.calls[index]!;
    const parsed = new URL(String(url));
    return {
      path: parsed.pathname,
      search: parsed.search,
      method: init?.method ?? 'GET',
      body: init?.body,
      headers: new Headers(init?.headers),
    };
  };
  return { api, call };
}

describe('exports api', () => {
  it('reads the recent runs of an Institution (PLT-51), encoding its ID', async () => {
    const page = exportPage([exportRun()]);
    const { api, call } = setup({
      ...ok(page.items),
      body: { ...(ok(page.items).body as object), meta: page.meta },
    });
    expect(await api.recent('a/b')).toEqual(page);
    expect(call(0)).toMatchObject({
      path: '/v1/platform/institutions/a%2Fb/exports',
      search: '?page=1&limit=20',
      method: 'GET',
    });
  });

  it('starts an export with its body and Idempotency-Key (PLT-38)', async () => {
    const { api, call } = setup(ok({ exportId: 'e1', runStatus: 1 }, 'ACCEPTED', 202));
    expect(
      await api.start('i1', { includesSensitive: true, reason: 'Court order 41/2026' }, 'key-1'),
    ).toEqual({
      exportId: 'e1',
      runStatus: 1,
    });
    expect(call(0)).toMatchObject({ path: '/v1/platform/institutions/i1/exports', method: 'POST' });
    expect(call(0).headers.get('Idempotency-Key')).toBe('key-1');
    expect(JSON.parse(String(call(0).body))).toEqual({
      includesSensitive: true,
      reason: 'Court order 41/2026',
    });
  });

  it('asks for a link to the ZIP (PLT-52)', async () => {
    const link = { url: 'https://files.test/e1.zip', expiresAt: '2026-12-23T05:40:00.000Z' };
    const { api, call } = setup(ok(link));
    expect(await api.downloadLink('e1')).toEqual(link);
    expect(call(0)).toMatchObject({ path: '/v1/platform/exports/e1/download', method: 'GET' });
  });
});
