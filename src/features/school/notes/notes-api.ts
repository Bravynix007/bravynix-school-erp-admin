import { api, type ApiClient } from '@/lib/api/client';
import type { Note, NoteFields } from './types';

/** The person's own notes (API design 9.10, NOTE-01 to NOTE-04). */
export function createNotesApi(client: ApiClient = api) {
  const one = (id: string) => `notes/${encodeURIComponent(id)}`;
  return {
    /** NOTE-01: every note of the person, pinned first and then the one changed last. Not paged. */
    list: () => client.data<Note[]>('notes'),
    /** NOTE-02. */
    create: (body: NoteFields) => client.data<Note>('notes', { method: 'POST', body }),
    /** NOTE-03: what is sent changes, and what is left out stays. */
    update: (id: string, body: NoteFields | { isPinned: boolean }) =>
      client.data<Note>(one(id), { method: 'PATCH', body }),
    /** NOTE-04: deletes the note for good. */
    remove: (id: string) => client.data<unknown>(one(id), { method: 'DELETE' }),
  };
}

export const notesApi = createNotesApi();
