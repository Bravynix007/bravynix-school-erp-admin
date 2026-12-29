'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { classesKey } from '../classes/use-classes';
import { diaryApi } from './diary-api';
import type { DiaryEntry, DiaryFields } from './types';

const ENTRIES_KEY = ['school', 'diary', 'entries'] as const;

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

/** DIA-05, read each time the form is opened. */
export function useDiarySubjects(sectionId: string) {
  return useQuery({
    queryKey: ['school', 'diary', 'subjects', sectionId],
    queryFn: () => diaryApi.subjects(sectionId),
    gcTime: 0,
  });
}

/**
 * A change to the diary. However it ends, the entries are read again, which finds a list out of date, and so is Home,
 * which counts the entries still to write and shows the last ones.
 */
function useDiaryWrite<V, R>(write: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ENTRIES_KEY }),
        queryClient.invalidateQueries({ queryKey: ['school', 'home'] }),
      ]),
  });
}

/** DIA-02, or DIA-03 when `entry` is given. */
export const useSaveEntry = (sectionId: string) =>
  useDiaryWrite(({ entry, fields }: { entry?: DiaryEntry; fields: DiaryFields }) =>
    entry ? diaryApi.change(entry, fields) : diaryApi.add(sectionId, fields),
  );

/** DIA-04. */
export const useRemoveEntry = () => useDiaryWrite((id: string) => diaryApi.remove(id));
