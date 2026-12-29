import { api, type ApiClient } from '@/lib/api/client';
import type { EventFields, EventPlace, SchoolEvent } from './types';

/** The events and holidays the person is told about, and what an Owner or an Admin does with them (API design 10.26). */
export function createEventsApi(client: ApiClient = api) {
  const one = (id: string) => `events/${encodeURIComponent(id)}`;
  return {
    /** EVT-01: those with a day from `from` to `to`, earliest first; only the holidays with `holidaysOnly`. */
    list: (from: string, to: string, holidaysOnly: boolean) =>
      client.data<SchoolEvent[]>('events', { query: { from, to, holidays: holidaysOnly || undefined } }),
    /** EVT-03: one event; 404 for one that is not the person's to read. */
    get: (id: string) => client.data<SchoolEvent>(one(id)),
    /** EVT-02. */
    create: (body: EventFields & EventPlace) => client.data<SchoolEvent>('events', { method: 'POST', body }),
    /** EVT-04, on the version that was read. */
    update: (id: string, body: EventFields & { version: number }) =>
      client.data<SchoolEvent>(one(id), { method: 'PATCH', body }),
    /** EVT-05. */
    remove: (id: string) => client.data<unknown>(one(id), { method: 'DELETE' }),
    /** EVT-06, for an Owner: the event moves to the whole Society or to one Institution. */
    move: (id: string, body: EventPlace & { version: number }) =>
      client.data<SchoolEvent>(`${one(id)}/scope`, { method: 'POST', body }),
  };
}

export const eventsApi = createEventsApi();
