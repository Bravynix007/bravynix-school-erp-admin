import { describe, expect, it } from 'vitest';
import { ApiClient } from '@/lib/api/client';
import { fakeFetch, ok } from '@/test/fake-api';
import { createDeletionApi } from './deletion-api';

const apiWith = (fetch: ReturnType<typeof fakeFetch>) =>
  createDeletionApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));

describe('deletion api', () => {
  it('previews, reads, schedules and cancels on the Society’s own paths (PLT-61 to PLT-64)', async () => {
    const fetch = fakeFetch(ok({}), ok({}), ok({}), ok({}));
    const api = apiWith(fetch);
    const body = { confirmName: 'Sri Vidya', totpCode: '123456', version: 3 };
    await api.preview('s1');
    await api.state('s1');
    await api.schedule('s1', body);
    await api.cancel('s1');
    const sent = fetch.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}`);
    const society = 'http://api.test/v1/platform/societies/s1';
    expect(sent).toEqual([
      `GET ${society}/deletion-preview`,
      `GET ${society}/deletion`,
      `POST ${society}/deletion`,
      `DELETE ${society}/deletion`,
    ]);
    expect(JSON.parse(String(fetch.mock.calls[2]![1]?.body))).toEqual(body);
  });

  it('encodes the ID it puts in the path', async () => {
    const fetch = fakeFetch(ok({}));
    await apiWith(fetch).state('a/../b');
    expect(String(fetch.mock.calls[0]![0])).toContain('/platform/societies/a%2F..%2Fb/deletion');
  });
});
