import { ApiError } from '@/lib/api/api-error';
import { api, type ApiClient } from '@/lib/api/client';
import type { AuditEntry, AuditPage, AuditQuery } from './types';

/** PLT-37 (API design 9.2): every entry of every Society and the platform's own, newest first, by cursor. */
export function createAuditApi(client: ApiClient = api) {
  return {
    async list(query: AuditQuery, cursor?: string): Promise<AuditPage> {
      const envelope = await client.request<AuditEntry[]>('platform/audit-logs', {
        query: { ...query, cursor },
        // A log that grows must never show an old page from the browser's cache.
        cache: 'no-cache',
      });
      const meta = envelope.meta;
      if (!envelope.data || !meta || !('hasMore' in meta)) {
        throw new ApiError(500, 'UNEXPECTED_RESPONSE', 'Something went wrong', envelope.requestId);
      }
      return { items: envelope.data, nextCursor: meta.hasMore ? meta.nextCursor : null };
    },
  };
}

export const auditApi = createAuditApi();
