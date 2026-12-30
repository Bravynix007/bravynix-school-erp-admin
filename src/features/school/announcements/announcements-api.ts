import { api, type ApiClient } from '@/lib/api/client';
import type { Audiences, NewAnnouncement, SentAnnouncement } from './types';

/** ANN-01 and ANN-02. */
export function createAnnouncementsApi(client: ApiClient = api) {
  return {
    audiences: () => client.data<Audiences>('announcements/audiences'),
    /** Accepted and sent on after the answer. The key makes a second send harmless: nobody is told twice. */
    send: (body: NewAnnouncement, idempotencyKey: string) =>
      client.data<SentAnnouncement>('announcements', { method: 'POST', body, idempotencyKey }),
  };
}

export const announcementsApi = createAnnouncementsApi();
