import { describe, expect, it } from 'vitest';
import { ApiClient } from '@/lib/api/client';
import { fakeFetch, ok } from '@/test/fake-api';
import { createMessagesApi } from './messages-api';

describe('messages api', () => {
  it('sends with the Idempotency-Key of the form (PLT-55)', async () => {
    const fetch = fakeFetch(ok({ id: 'm1', recipientCount: 2 }, 'SENDING', 202));
    const api = createMessagesApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
    const body = { audienceType: 1 as const, title: 'A', body: 'B' };
    await expect(api.send(body, 'key-1')).resolves.toEqual({ id: 'm1', recipientCount: 2 });
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe('http://api.test/v1/platform/messages');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('key-1');
    expect(JSON.parse(String(init?.body))).toEqual(body);
  });

  it('reads a page of what was sent (PLT-56)', async () => {
    const meta = { page: 2, limit: 20, totalItems: 21, totalPages: 2 };
    const fetch = fakeFetch({ status: 200, body: { ...(ok([]).body as object), meta } });
    const api = createMessagesApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
    await expect(api.list(2, 20)).resolves.toEqual({ items: [], meta });
    expect(String(fetch.mock.calls[0]![0])).toBe('http://api.test/v1/platform/messages?page=2&limit=20');
  });
});
