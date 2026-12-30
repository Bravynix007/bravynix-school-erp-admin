'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { allPages, LARGEST_PAGE } from '@/lib/api/lists';
import { currentYearKey } from '../academic-years/use-academic-years';
import { classesKey } from '../classes/use-classes';
import { STAFF_KEY } from '../staff/use-staff';
import { staffApi } from '../staff/staff-api';
import { SUBJECTS_KEY } from '../subjects/use-subjects';
import { timetableApi } from './timetable-api';
import type { EntryInput, TimetableEntry } from './types';

const TIMETABLE_KEY = ['school', 'timetable'] as const;

/** Refusals that say something the form offered has since been closed, removed or blocked. */
const WITHDRAWN = new Set([
  'REFERENCE_INACTIVE',
  'INVALID_SLOT',
  'STAFF_BLOCKED',
  'STAFF_NOT_AT_INSTITUTION',
]);

export const teachersKey = (institutionId: string) => [...STAFF_KEY, 'teachers', institutionId] as const;

/*
 * A week is read each time it is opened: what changes it is often changed on another page, such as a period's times,
 * a subject's name or the current year.
 */

/** TT-01: the week of a section. A section that is not found is looked for in its class again. */
export function useSectionWeek(institutionId: string, sectionId: string) {
  const queryClient = useQueryClient();
  const week = useQuery({
    queryKey: [...TIMETABLE_KEY, 'section', sectionId],
    queryFn: () => timetableApi.sectionWeek(sectionId),
    staleTime: 0,
  });
  const gone = week.error instanceof ApiError && week.error.code === 'NOT_FOUND';
  useEffect(() => {
    if (gone) void queryClient.invalidateQueries({ queryKey: classesKey(institutionId) });
  }, [gone, week.errorUpdatedAt, institutionId, queryClient]);
  return week;
}

/** TT-01: the signed-in teacher's own week at an Institution. */
export function useOwnWeek(institutionId: string) {
  return useQuery({
    queryKey: [...TIMETABLE_KEY, 'own', institutionId],
    queryFn: () => timetableApi.ownWeek(institutionId),
    staleTime: 0,
  });
}

/** Every staff member based at an Institution who can be given a lesson: all of them but the blocked. */
export function useTeachers(institutionId: string) {
  return useQuery({
    queryKey: teachersKey(institutionId),
    queryFn: async () => {
      const all = await allPages((page) =>
        staffApi.list({ institutionId, page, limit: LARGEST_PAGE, q: '' }),
      );
      return all.filter((member) => !member.isBlocked);
    },
  });
}

/**
 * A change to a week. However it ends, the weeks are read again, which finds one out of date, and so is Home, which
 * shows the periods of today. When something offered was withdrawn, what is offered is read again too: the section
 * and, with them, the periods, subjects and teachers.
 */
function useWeekWrite<V, R>(institutionId: string, write: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: (_, error) => {
      const withdrawn = error instanceof ApiError && WITHDRAWN.has(error.code);
      const offered = [classesKey(institutionId), currentYearKey(institutionId), SUBJECTS_KEY];
      const stale = [
        TIMETABLE_KEY,
        ['school', 'home'],
        ...(withdrawn ? [...offered, teachersKey(institutionId)] : []),
      ];
      return Promise.all(stale.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

/** TT-02, or TT-03 when `entry` is given. */
export const useSaveEntry = (institutionId: string, sectionId: string) =>
  useWeekWrite(institutionId, ({ entry, input }: { entry?: TimetableEntry; input: EntryInput }) =>
    entry ? timetableApi.change(entry, input) : timetableApi.add(sectionId, input),
  );

/** TT-04. */
export const useRemoveEntry = (institutionId: string) =>
  useWeekWrite(institutionId, (id: string) => timetableApi.remove(id));
