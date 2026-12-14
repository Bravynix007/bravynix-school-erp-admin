import { describe, expect, it } from 'vitest';
import { ApiClient } from '@/lib/api/client';
import { fakeFetch, ok } from '@/test/fake-api';
import { usageRow } from '@/test/ai-usage';
import { createAiUsageApi } from './ai-usage-api';

function setup(...replies: Parameters<typeof fakeFetch>) {
  const fetch = fakeFetch(...replies);
  const api = createAiUsageApi(new ApiClient({ baseUrl: 'http://api.test/v1', fetch }));
  const call = (index: number) => {
    const [url, init] = fetch.mock.calls[index]!;
    const parsed = new URL(String(url));
    return {
      path: parsed.pathname,
      method: init?.method ?? 'GET',
      params: Object.fromEntries(parsed.searchParams),
      body: init?.body,
    };
  };
  const init = (index: number) => fetch.mock.calls[index]![1];
  return { api, call, init };
}

const meta = {
  page: 1,
  limit: 20,
  totalItems: 1,
  totalPages: 1,
  platform: { defaultMonthlyQuestionCap: 3000, paused: false },
};
const reply = (patch: object = meta) => ({
  status: 200,
  body: { ...(ok([usageRow()]).body as object), meta: patch },
});
const query = { month: '', q: '', sort: 'questionsThisMonth', page: 1, limit: 20 } as const;

describe('ai usage api', () => {
  it('reads the page and the platform figures that come in its meta (PLT-46)', async () => {
    const { api, call } = setup(reply());
    const page = await api.list(query);
    expect(page.items).toEqual([usageRow()]);
    expect(page.platform).toEqual({ defaultMonthlyQuestionCap: 3000, paused: false });
    expect(page.meta).toEqual({ page: 1, limit: 20, totalItems: 1, totalPages: 1 });
    expect(call(0)).toMatchObject({
      path: '/v1/platform/ai-usage',
      method: 'GET',
      params: { sort: 'questionsThisMonth', page: '1', limit: '20' },
    });
  });

  it('never takes the list from the browser cache, as the numbers move with every question', async () => {
    const { api, init } = setup(reply());
    await api.list(query);
    expect(init(0)?.cache).toBe('no-cache');
  });

  it('sends the month, and a search only from two characters', async () => {
    const { api, call } = setup(reply(), reply());
    await api.list({ ...query, month: '2026-11', q: ' vi ', sort: 'capUsedPercent' });
    expect(call(0).params).toMatchObject({ month: '2026-11', q: 'vi', sort: 'capUsedPercent' });
    await api.list({ ...query, q: 'v' });
    expect(call(1).params).not.toHaveProperty('q');
    expect(call(1).params).not.toHaveProperty('month');
  });

  it('refuses a page without the platform figures', async () => {
    const { api } = setup(reply({ page: 1, limit: 20, totalItems: 1, totalPages: 1 }));
    await expect(api.list(query)).rejects.toMatchObject({ code: 'UNEXPECTED_RESPONSE' });
  });

  it('changes the settings of an Institution with the version it read (PLT-47)', async () => {
    const { api, call } = setup(ok(usageRow({ version: 4 })));
    await api.setSettings('a/b', { version: 3, aiEnabled: false, monthlyQuestionCap: null });
    expect(call(0)).toMatchObject({ path: '/v1/platform/institutions/a%2Fb/ai-settings', method: 'PATCH' });
    expect(JSON.parse(String(call(0).body))).toEqual({
      version: 3,
      aiEnabled: false,
      monthlyQuestionCap: null,
    });
  });
});
