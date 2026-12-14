import { ApiError } from '@/lib/api/api-error';
import { api, type ApiClient } from '@/lib/api/client';
import type { AiReport, AiReportDetail, AiReportPage, AiReportQuery, ChangeStatusBody } from './types';

/** PLT-34 to PLT-36 (API design 10.28): every report with its chat copy, and its status. */
export function createAiReportsApi(client: ApiClient = api) {
  const path = (id: string) => `platform/ai-reports/${encodeURIComponent(id)}`;
  return {
    /** Newest first, by cursor. */
    async list(query: AiReportQuery, cursor?: string): Promise<AiReportPage> {
      const envelope = await client.request<AiReport[]>('platform/ai-reports', {
        query: { ...query, cursor },
        // A queue that grows must never show an old page from the browser's cache.
        cache: 'no-cache',
      });
      const meta = envelope.meta;
      if (!envelope.data || !meta || !('hasMore' in meta)) {
        throw new ApiError(500, 'UNEXPECTED_RESPONSE', 'Something went wrong', envelope.requestId);
      }
      return { items: envelope.data, nextCursor: meta.hasMore ? meta.nextCursor : null };
    },
    get: (id: string) => client.data<AiReportDetail>(path(id), { cache: 'no-cache' }),
    changeStatus: (id: string, body: ChangeStatusBody) =>
      client.data<AiReportDetail>(`${path(id)}/status`, { method: 'POST', body }),
  };
}

export const aiReportsApi = createAiReportsApi();
