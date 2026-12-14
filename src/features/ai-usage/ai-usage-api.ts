import { ApiError } from '@/lib/api/api-error';
import { api, type ApiClient } from '@/lib/api/client';
import type { AiPlatformInfo, AiSettingsBody, AiUsagePage, AiUsageQuery, AiUsageRow } from './types';

/** PLT-46 and PLT-47 (API design 10.28a): the AI use of every Institution this month, and its cap and switch. */
export function createAiUsageApi(client: ApiClient = api) {
  return {
    async list(query: AiUsageQuery): Promise<AiUsagePage> {
      const envelope = await client.request<AiUsageRow[]>('platform/ai-usage', {
        query: {
          month: query.month || undefined,
          q: query.q.trim().length >= 2 ? query.q.trim() : undefined,
          sort: query.sort,
          page: query.page,
          limit: query.limit,
        },
        // The numbers move with every question asked: never an old page from the browser's cache.
        cache: 'no-cache',
      });
      const meta = envelope.meta as (typeof envelope.meta & { platform?: AiPlatformInfo }) | null;
      if (!envelope.data || !meta || !('totalItems' in meta) || !meta.platform) {
        throw new ApiError(500, 'UNEXPECTED_RESPONSE', 'Something went wrong', envelope.requestId);
      }
      const { platform, ...page } = meta;
      return { items: envelope.data, meta: page, platform };
    },
    /** The answer is the Institution's row of this month, with its new `version`. */
    setSettings: (institutionId: string, body: AiSettingsBody) =>
      client.data<AiUsageRow>(`platform/institutions/${encodeURIComponent(institutionId)}/ai-settings`, {
        method: 'PATCH',
        body,
      }),
  };
}

export const aiUsageApi = createAiUsageApi();
