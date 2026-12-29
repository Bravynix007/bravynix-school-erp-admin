import { api, type ApiClient } from '@/lib/api/client';
import type { EntryInput, TimetableEntry } from './types';

/** A break names no subject or teacher, and the server refuses one that does. */
const bodyOf = ({ subjectId, staffMemberId, ...place }: EntryInput) =>
  place.isBreak ? place : { ...place, subjectId, staffMemberId };

/** TT-01 to TT-04 (API design 9.7). */
export function createTimetableApi(client: ApiClient = api) {
  const entry = (id: string) => `timetable/entries/${encodeURIComponent(id)}`;
  const read = (query: Record<string, string>) =>
    client.data<TimetableEntry[]>('timetable/entries', { query });
  return {
    sectionWeek: (sectionId: string) => read({ sectionId }),
    /** The signed-in teacher's own lessons at an Institution. */
    ownWeek: (institutionId: string) => read({ staffMemberId: 'me', institutionId }),
    add: (sectionId: string, input: EntryInput) =>
      client.data<TimetableEntry>('timetable/entries', {
        method: 'POST',
        body: { sectionId, ...bodyOf(input) },
      }),
    change: (before: TimetableEntry, input: EntryInput) =>
      client.data<TimetableEntry>(entry(before.id), {
        method: 'PATCH',
        body: { version: before.version, ...bodyOf(input) },
      }),
    remove: (id: string) => client.data<unknown>(entry(id), { method: 'DELETE' }),
  };
}

export const timetableApi = createTimetableApi();
