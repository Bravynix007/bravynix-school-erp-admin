'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { notesApi } from './notes-api';
import type { Note, NoteFields } from './types';

const NOTES_KEY = ['school', 'notes'] as const;
const LIST_KEY = [...NOTES_KEY, 'list'] as const;
const oneKey = (id: string) => [...NOTES_KEY, 'one', id] as const;

/** NOTE-01. */
export function useNotes() {
  return useQuery({ queryKey: LIST_KEY, queryFn: notesApi.list });
}

/**
 * One note. No endpoint reads one, so it is found in the person's list (NOTE-01); one that is not there is
 * `NOT_FOUND`. `readAgain` asks the server on every visit, for a form that must start from what is stored.
 */
export function useNote(id: string, { readAgain = false } = {}) {
  return useQuery({
    queryKey: oneKey(id),
    queryFn: async () => {
      const note = (await notesApi.list()).find((one) => one.id === id);
      if (!note) throw new ApiError(404, 'NOT_FOUND', '', null);
      return note;
    },
    refetchOnMount: readAgain ? 'always' : true,
  });
}

/**
 * A change to one note, made or refused: the list is read again, as its order goes by what changed last. A refused one
 * leaves what was read of the note out of date too, as only the answer may have been lost: `reread` says whether it
 * is asked for again now, so that a note gone says so, or when the note is next opened.
 */
function useNoteChange<T>(
  change: (input: T) => Promise<Note>,
  id?: string,
  reread: 'active' | 'none' = 'active',
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (saved) => queryClient.setQueryData(oneKey(saved.id), saved),
    onError: () => {
      if (id) void queryClient.invalidateQueries({ queryKey: oneKey(id), refetchType: reread });
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

/**
 * NOTE-02, or NOTE-03 when `id` is given. A refused change does not read the note again while its form is open:
 * finding it gone would take away the form, and what was typed in it.
 */
export function useSaveNote(id?: string) {
  return useNoteChange(
    (fields: NoteFields) => (id === undefined ? notesApi.create(fields) : notesApi.update(id, fields)),
    id,
    'none',
  );
}

/** NOTE-03: pins the note, or takes the pin off. */
export function usePinNote(id: string) {
  return useNoteChange((isPinned: boolean) => notesApi.update(id, { isPinned }), id);
}

/** NOTE-04. A note that is already gone is what the person wanted. */
export function useDeleteNote(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      notesApi.remove(id).catch((error: unknown) => {
        if (!(error instanceof ApiError && error.code === 'NOT_FOUND')) throw error;
      }),
    onSuccess: () => {
      // Asked again only when it is next opened: the page that is closing must not read it now.
      void queryClient.invalidateQueries({ queryKey: oneKey(id), refetchType: 'none' });
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}
