'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { CLASSES_KEY, classesKey } from '../classes/use-classes';
import { diaryApi } from './diary-api';
import type { DiaryEntry, DiaryFields } from './types';

const ENTRIES_KEY = ['school', 'diary', 'entries'] as const;
const SUBJECTS_KEY = ['school', 'diary', 'subjects'] as const;

/** DIA-01: the entries of a section on a day. A section that is not found is looked for in the list again. */
export function useDiary(institutionId: string, sectionId: string, date: string) {
  const queryClient = useQueryClient();
  const diary = useQuery({
    queryKey: [...ENTRIES_KEY, sectionId, date],
    queryFn: () => diaryApi.list(sectionId, date),
  });
  const gone = diary.error instanceof ApiError && diary.error.code === 'NOT_FOUND';
  useEffect(() => {
    if (gone) void queryClient.invalidateQueries({ queryKey: classesKey(institutionId) });
  }, [gone, diary.errorUpdatedAt, institutionId, queryClient]);
  return diary;
}

/** DIA-05, read each time the form is opened. A section refused as closed is looked for in the list again. */
export function useDiarySubjects(institutionId: string, sectionId: string) {
  const queryClient = useQueryClient();
  const subjects = useQuery({
    queryKey: [...SUBJECTS_KEY, sectionId],
    queryFn: () => diaryApi.subjects(sectionId),
    gcTime: 0,
  });
  const closed = subjects.error instanceof ApiError && subjects.error.code === 'REFERENCE_INACTIVE';
  useEffect(() => {
    if (closed) void queryClient.invalidateQueries({ queryKey: classesKey(institutionId) });
  }, [closed, subjects.errorUpdatedAt, institutionId, queryClient]);
  return subjects;
}

/**
 * A change to the diary. However it ends, the entries are read again, which finds a list out of date, and so is Home,
 * which counts the entries still to write and shows the last ones. A refusal of a section or a subject that was closed
 * since it was offered reads what is offered again: the entries of a closed section are still answered, so reading
 * them would not say.
 */
function useDiaryWrite<V, R>(write: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: (_, error) => {
      const closed = error instanceof ApiError && error.code === 'REFERENCE_INACTIVE';
      const stale = [ENTRIES_KEY, ['school', 'home'], ...(closed ? [CLASSES_KEY, SUBJECTS_KEY] : [])];
      return Promise.all(stale.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

/** DIA-02, or DIA-03 when `entry` is given. */
export const useSaveEntry = (sectionId: string) =>
  useDiaryWrite(({ entry, fields }: { entry?: DiaryEntry; fields: DiaryFields }) =>
    entry ? diaryApi.change(entry, fields) : diaryApi.add(sectionId, fields),
  );

/** DIA-04. */
export const useRemoveEntry = () => useDiaryWrite((id: string) => diaryApi.remove(id));
