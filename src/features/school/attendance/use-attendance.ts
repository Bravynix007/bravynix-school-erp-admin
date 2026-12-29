'use client';

import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { attendanceApi } from './attendance-api';
import { OUT_OF_DATE } from './marks';
import type { MarkChange, NewRegister } from './types';

/** Every write of a register, so that the pickers can wait while one is on its way. */
const WRITE_KEY = ['school', 'attendance', 'write'] as const;

const rosterKey = (sectionId: string, date: string) =>
  ['school', 'attendance', 'roster', sectionId, date] as const;

/** ATT-09: the classes and sections of an Institution. */
export function useAttendanceSections(institutionId: string) {
  return useQuery({
    queryKey: ['school', 'attendance', 'sections', institutionId],
    queryFn: () => attendanceApi.sections(institutionId),
  });
}

/**
 * ATT-01. It is read when a section and day are chosen and after a change, never behind the person's back: the marks
 * on screen were made over the roll they see.
 */
export function useRoster(sectionId: string, date: string) {
  return useQuery({
    queryKey: rosterKey(sectionId, date),
    queryFn: () => attendanceApi.roster(sectionId, date),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export const useRegisterBusy = () => useIsMutating({ mutationKey: WRITE_KEY }) > 0;

/**
 * A change to a register. The roll is read again once it goes through, or when the refusal says the roll on screen was
 * out of date; the write counts as on its way until then.
 */
function useRegisterWrite<V, R>(sectionId: string, date: string, write: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  const readAgain = () =>
    Promise.all([
      queryClient.refetchQueries({ queryKey: rosterKey(sectionId, date), exact: true }),
      // The home cards count what has been marked.
      queryClient.invalidateQueries({ queryKey: ['school', 'home'] }),
    ]);
  return useMutation({
    mutationKey: WRITE_KEY,
    mutationFn: write,
    onSuccess: readAgain,
    onError: (error) => (error instanceof ApiError && OUT_OF_DATE.has(error.code) ? readAgain() : undefined),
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
