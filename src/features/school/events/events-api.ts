import { api, type ApiClient } from '@/lib/api/client';
import type { SchoolEvent } from './types';

/** The events and holidays the person is told about (API design 10.26). */
export function createEventsApi(client: ApiClient = api) {
  return {
    /** EVT-01: those with a day from `from` to `to`, earliest first; only the holidays with `holidaysOnly`. */
    list: (from: string, to: string, holidaysOnly: boolean) =>
      client.data<SchoolEvent[]>('events', { query: { from, to, holidays: holidaysOnly || undefined } }),
    /** EVT-03: one event; 404 for one that is not the person's to read. */
    get: (id: string) => client.data<SchoolEvent>(`events/${encodeURIComponent(id)}`),
  };
}

export const eventsApi = createEventsApi();
