import { describe, expect, it } from 'vitest';
import { ApiClient } from '@/lib/api/client';
import { entry } from '@/test/audit';
import { fakeFetch, ok } from '@/test/fake-api';
import { createAuditApi } from './audit-api';

function setup(...replies: Parameters<typeof fakeFetch>) {
  const fetch = fakeFetch(...replies);
  const api = createAuditApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
  const params = (index: number) => {
    const [url] = fetch.mock.calls[index]!;
    const parsed = new URL(String(url));
    return { path: parsed.pathname, params: Object.fromEntries(parsed.searchParams) };
  };
  return { api, params };
}

const reply = (meta: object) => ({ status: 200, body: { ...(ok([entry()]).body as object), meta } });

describe('audit api', () => {
  it('reads the log with its filters and no cursor on the first page (PLT-37)', async () => {
    const { api, params } = setup(reply({ limit: 50, nextCursor: 'c2', hasMore: true }));
    const page = await api.list({
      societyId: 's1',
      actorRoleCode: 1,
      action: 'owner.add',
      from: '2026-12-01',
      to: '2026-12-08',
      limit: 50,
    });
    expect(page.items).toEqual([entry()]);
    expect(page.nextCursor).toBe('c2');
    expect(params(0).path).toBe('/v1/platform/audit-logs');
    expect(params(0).params).toEqual({
      societyId: 's1',
      actorRoleCode: '1',
      action: 'owner.add',
      from: '2026-12-01',
      to: '2026-12-08',
      limit: '50',
    });
  });

  it('sends the cursor it was given, and ends the list when there is no more', async () => {
    const { api, params } = setup(reply({ limit: 50, nextCursor: null, hasMore: false }));
    const page = await api.list({ limit: 50 }, 'c2');
    expect(params(0).params).toEqual({ limit: '50', cursor: 'c2' });
    expect(page.nextCursor).toBeNull();
  });

  it('refuses an answer that is not a cursor page', async () => {
    const { api } = setup({
      status: 200,
      body: { ...(ok([entry()]).body as object), meta: { page: 1, limit: 20, totalItems: 1, totalPages: 1 } },
    });
    await expect(api.list({ limit: 50 })).rejects.toMatchObject({ code: 'UNEXPECTED_RESPONSE' });
  });
});
