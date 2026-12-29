'use client';

import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { attendanceApi } from './attendance-api';
import { OUT_OF_DATE, SECTION_GONE } from './marks';
import type { Mark, MarkChange, NewRegister } from './types';

/** Every write of a register, so that the pickers can wait while one is on its way. */
const WRITE_KEY = ['school', 'attendance', 'write'] as const;

/** Every student's months and days, which a change to any register may have changed. */
export const STUDENT_KEY = ['school', 'attendance', 'student'] as const;

const SECTIONS_KEY = ['school', 'attendance', 'sections'] as const;

/** Under it, the marks of each roll that are not yet sent. */
const KEPT_KEY = ['school', 'attendance', 'kept'] as const;

const sectionGone = (error: unknown) => error instanceof ApiError && SECTION_GONE.has(error.code);

const rosterKey = (sectionId: string, date: string) =>
  ['school', 'attendance', 'roster', sectionId, date] as const;

/** ATT-09: the classes and sections of an Institution. */
export function useAttendanceSections(institutionId: string) {
  return useQuery({
    queryKey: [...SECTIONS_KEY, institutionId],
    queryFn: () => attendanceApi.sections(institutionId),
  });
}

/**
 * ATT-01. It is read when a section and day are chosen and after a change, never behind the person's back: the marks
 * on screen were made over the roll they see.
 */
export function useRoster(sectionId: string, date: string) {
  const queryClient = useQueryClient();
  const roster = useQuery({
    queryKey: rosterKey(sectionId, date),
    queryFn: () => attendanceApi.roster(sectionId, date),
    gcTime: 0,
    staleTime: Infinity,
  });
  const gone = sectionGone(roster.error);
  useEffect(() => {
    if (gone) void queryClient.invalidateQueries({ queryKey: SECTIONS_KEY });
  }, [gone, roster.errorUpdatedAt, queryClient]);
  return roster;
}

/** Marks that were set and not sent, and what the roll they were set over said. */
export interface KeptMarks {
  over: string;
  marks: Record<string, Mark>;
}

/**
 * Holds the marks of a roll while the person is at a student's page, as the app holds them under it. `kept` is what
 * was held when the roll opened; it is taken once. Signing out clears it with everything else read.
 */
export function useKeptMarks(sectionId: string, date: string) {
  const queryClient = useQueryClient();
  const [kept] = useState(() => queryClient.getQueryData<KeptMarks>([...KEPT_KEY, sectionId, date]));
  useEffect(() => {
    queryClient.removeQueries({ queryKey: [...KEPT_KEY, sectionId, date] });
  }, [queryClient, sectionId, date]);
  const keep = (marks: KeptMarks) => {
    queryClient.setQueryDefaults(KEPT_KEY, { gcTime: Infinity });
    queryClient.setQueryData([...KEPT_KEY, sectionId, date], marks);
  };
  return { kept, keep };
}

/** ATT-07: a month (`YYYY-MM`) of a student. */
export function useStudentMonth(studentId: string, month: string) {
  return useQuery({
    queryKey: [...STUDENT_KEY, studentId, month],
    queryFn: () => attendanceApi.month(studentId, month),
  });
}

/** ATT-08: a day of a student, read each time it is opened. */
export function useStudentDay(studentId: string, date: string) {
  return useQuery({
    queryKey: [...STUDENT_KEY, studentId, date],
    queryFn: () => attendanceApi.day(studentId, date),
    gcTime: 0,
  });
}

export const useRegisterBusy = () => useIsMutating({ mutationKey: WRITE_KEY }) > 0;

/**
 * A change to a register. The roll is read again once it goes through, or when the refusal says the roll on screen was
 * out of date; the write counts as on its way until then. A refusal that says the section is gone reads the list of
 * them too: the roll of a closed section is still answered, so reading it would not say.
 */
function useRegisterWrite<V, R>(sectionId: string, date: string, write: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  const readAgain = () =>
    Promise.all([
      queryClient.refetchQueries({ queryKey: rosterKey(sectionId, date), exact: true }),
      // The home cards and the students' calendars count what has been marked.
      queryClient.invalidateQueries({ queryKey: ['school', 'home'] }),
      queryClient.invalidateQueries({ queryKey: STUDENT_KEY }),
    ]);
  return useMutation({
    mutationKey: WRITE_KEY,
    mutationFn: write,
    onSuccess: readAgain,
    onError: (error) => {
      if (sectionGone(error)) {
        return Promise.all([readAgain(), queryClient.invalidateQueries({ queryKey: SECTIONS_KEY })]);
      }
      return error instanceof ApiError && OUT_OF_DATE.has(error.code) ? readAgain() : undefined;
    },
  });
}

export const useSubmitRegister = (sectionId: string, date: string) =>
  useRegisterWrite(sectionId, date, ({ body, key }: { body: NewRegister; key: string }) =>
    attendanceApi.submit(body, key),
  );

export const useCorrectRegister = (sectionId: string, date: string) =>
  useRegisterWrite(
    sectionId,
    date,
    ({ id, version, changes }: { id: string; version: number; changes: MarkChange[] }) =>
      attendanceApi.correct(id, version, changes),
  );

export const useVoidRegister = (sectionId: string, date: string) =>
  useRegisterWrite(
    sectionId,
    date,
    ({ id, version, reason }: { id: string; version: number; reason: string }) =>
      attendanceApi.voidRegister(id, version, reason),
  );
