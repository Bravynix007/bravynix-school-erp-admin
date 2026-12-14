import { describe, expect, it } from 'vitest';
import { ApiClient } from '@/lib/api/client';
import { detail, report } from '@/test/ai-reports';
import { fakeFetch, ok } from '@/test/fake-api';
import { createAiReportsApi } from './ai-reports-api';

function setup(...replies: Parameters<typeof fakeFetch>) {
  const fetch = fakeFetch(...replies);
  const api = createAiReportsApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
  const call = (index: number) => {
    const [url, init] = fetch.mock.calls[index]!;
    const parsed = new URL(String(url));
    return {
      path: parsed.pathname,
      method: init?.method ?? 'GET',
      params: Object.fromEntries(parsed.searchParams),
      body: init?.body,
      cache: init?.cache,
    };
  };
  return { api, call };
}

const reply = (meta: object) => ({ status: 200, body: { ...(ok([report()]).body as object), meta } });

describe('ai reports api', () => {
  it('reads a page with its filters and no cursor on the first page (PLT-34)', async () => {
    const { api, call } = setup(reply({ limit: 25, nextCursor: 'c2', hasMore: true }));
    const page = await api.list({ reportStatus: 2, societyId: 's1', limit: 25 });
    expect(page).toEqual({ items: [report()], nextCursor: 'c2' });
    expect(call(0)).toMatchObject({
      path: '/v1/platform/ai-reports',
      params: { reportStatus: '2', societyId: 's1', limit: '25' },
    });
  });

  it('sends the cursor, and ends the queue when there is no more', async () => {
    const { api, call } = setup(reply({ limit: 25, nextCursor: null, hasMore: false }));
    const page = await api.list({ limit: 25 }, 'c2');
    expect(call(0).params).toEqual({ limit: '25', cursor: 'c2' });
    expect(page.nextCursor).toBeNull();
  });

  it('ends the queue when hasMore is false, whatever cursor comes with it', async () => {
    const { api } = setup(reply({ limit: 25, nextCursor: 'stale', hasMore: false }));
    expect((await api.list({ limit: 25 })).nextCursor).toBeNull();
  });

  it('never reads the queue or a report from the browser cache', async () => {
    const { api, call } = setup(reply({ limit: 25, nextCursor: null, hasMore: false }), ok(detail()));
    await api.list({ limit: 25 });
    await api.get('r1');
    expect(call(0).cache).toBe('no-cache');
    expect(call(1).cache).toBe('no-cache');
  });

  it('refuses a page that has no cursor meta', async () => {
    const { api } = setup(reply({ page: 1, limit: 25, totalItems: 1, totalPages: 1 }));
    await expect(api.list({ limit: 25 })).rejects.toMatchObject({ code: 'UNEXPECTED_RESPONSE' });
  });

  it('reads one report with its chat copy (PLT-35) and encodes the ID', async () => {
    const { api, call } = setup(ok(detail()));
    expect((await api.get('a/b')).chatCopy).toHaveLength(2);
    expect(call(0)).toMatchObject({ path: '/v1/platform/ai-reports/a%2Fb', method: 'GET' });
  });

  it('changes the status with the version it read (PLT-36)', async () => {
    const { api, call } = setup(ok(detail({ reportStatus: 3, version: 2, chatCopy: null })));
    await api.changeStatus('r1', { version: 1, reportStatus: 3, resolutionNote: 'Fixed the prompt' });
    expect(call(0)).toMatchObject({ path: '/v1/platform/ai-reports/r1/status', method: 'POST' });
    expect(JSON.parse(String(call(0).body))).toEqual({
      version: 1,
      reportStatus: 3,
      resolutionNote: 'Fixed the prompt',
    });
  });
});
