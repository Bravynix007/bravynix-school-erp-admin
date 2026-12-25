import { describe, expect, it } from 'vitest';
import { ApiClient } from '@/lib/api/client';
import { fakeFetch, ok } from '@/test/fake-api';
import { createSocietiesApi, statusQuery } from './societies-api';

function listed(query: Parameters<ReturnType<typeof createSocietiesApi>['list']>[0]) {
  const meta = { page: 1, limit: 20, totalItems: 0, totalPages: 0 };
  const fetch = fakeFetch({ status: 200, body: { ...(ok([]).body as object), meta } });
  const api = createSocietiesApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
  return api.list(query).then(() => new URL(String(fetch.mock.calls[0]![0])).searchParams);
}

const base = { page: 2, limit: 20, sort: '-name', q: '', status: '' };

describe('societies api', () => {
  it('encodes the ID it puts in the path, because it comes from the address bar', async () => {
    const fetch = fakeFetch(ok({}));
    const api = createSocietiesApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
    await api.get('a/../b?x=1');
    expect(String(fetch.mock.calls[0]![0])).toContain('/v1/platform/societies/a%2F..%2Fb%3Fx%3D1');
  });

  it('sets the logo with PLT-48, and clears it with null', async () => {
    const fetch = fakeFetch(ok({}), ok({}));
    const api = createSocietiesApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
    await api.setLogo('s1', 'f9');
    await api.setLogo('s1', null);
    expect(String(fetch.mock.calls[0]![0])).toBe('http://api.test/v1/platform/societies/s1/logo');
    expect(fetch.mock.calls[0]![1]?.method).toBe('PUT');
    expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({ logoFileId: 'f9' });
    expect(JSON.parse(String(fetch.mock.calls[1]![1]?.body))).toEqual({ logoFileId: null });
  });

  it('reactivates with a POST that carries no body (PLT-54)', async () => {
    const fetch = fakeFetch(ok({ id: 's1', status: 1 }));
    const api = createSocietiesApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
    await expect(api.reactivate('s1')).resolves.toEqual({ id: 's1', status: 1 });
    expect(String(fetch.mock.calls[0]![0])).toBe('http://api.test/v1/platform/societies/s1/reactivate');
    expect(fetch.mock.calls[0]![1]?.method).toBe('POST');
    expect(fetch.mock.calls[0]![1]?.body).toBeUndefined();
  });

  it('asks for the page, limit and sort it was given', async () => {
    const params = await listed(base);
    expect(params.get('page')).toBe('2');
    expect(params.get('limit')).toBe('20');
    expect(params.get('sort')).toBe('-name');
  });

  it('sends a search only from two characters, trimmed, because the API refuses shorter ones', async () => {
    expect((await listed({ ...base, q: 'a' })).has('q')).toBe(false);
    expect((await listed({ ...base, q: ' a ' })).has('q')).toBe(false);
    expect((await listed({ ...base, q: ' sv ' })).get('q')).toBe('sv');
  });

  it('maps the status filter to the API’s 1 and 0, and leaves "all" out', async () => {
    expect(statusQuery('active')).toEqual({ status: 1 });
    expect(statusQuery('inactive')).toEqual({ status: 0 });
    expect(statusQuery('deleted')).toEqual({ deleted: true });
    expect(statusQuery('')).toEqual({});
    expect((await listed({ ...base, status: 'inactive' })).get('status')).toBe('0');
    expect((await listed(base)).has('status')).toBe(false);
  });
});
