import { api, type ApiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/api-error';
import type { Notice, NoticePage, PushSetting } from './types';

/** The person's inbox and alert settings: NTF-01 to NTF-05, ME-05 and ME-06. */
export function createNotificationsApi(client: ApiClient = api) {
  return {
    async inbox(tab: number, cursor?: string): Promise<NoticePage> {
      const envelope = await client.request<Notice[]>('notifications', { query: { tab, cursor } });
      if (!envelope.data) {
        throw new ApiError(500, 'UNEXPECTED_RESPONSE', 'Something went wrong', envelope.requestId);
      }
      const meta = envelope.meta as { nextCursor: string | null; hasMore: boolean } | null;
      return { items: envelope.data, nextCursor: meta?.hasMore ? meta.nextCursor : null };
    },
    async unreadCount() {
      return (await client.data<{ count: number }>('notifications/unread-count')).count;
    },
    markRead(id: string) {
      return client.data<Notice>(`notifications/${id}/read`, { method: 'POST' });
    },
    markAllRead(tab: number) {
      return client.data('notifications/read-all', { method: 'POST', query: { tab } });
    },
    clear(tab: number) {
      return client.data('notifications', { method: 'DELETE', query: { tab } });
    },
    async settings() {
      const answer = await client.data<{ categories: PushSetting[] }>('me/notification-preferences');
      return answer.categories;
    },
    async setPush(setting: PushSetting) {
      const answer = await client.data<{ categories: PushSetting[] }>('me/notification-preferences', {
        method: 'PUT',
        body: { categories: [setting] },
      });
      return answer.categories;
    },
  };
}

export const notificationsApi = createNotificationsApi();
