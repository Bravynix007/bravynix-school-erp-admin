'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { academicYearsApi } from './academic-years-api';
import type { AcademicYear, YearFields } from './types';

const yearsKey = (institutionId: string) => ['school', 'academic-years', institutionId] as const;

export function useAcademicYears(institutionId: string) {
  return useQuery({
    queryKey: yearsKey(institutionId),
    queryFn: () => academicYearsApi.list(institutionId),
  });
}

/** A change moves the current mark or finds the list out of date, so the years are read again either way. */
function useYearChange<T>(institutionId: string, change: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSettled: () => queryClient.invalidateQueries({ queryKey: yearsKey(institutionId) }),
  });
}

/** AY-02, or AY-03 when `year` is given. */
export function useSaveAcademicYear(institutionId: string) {
  return useYearChange(institutionId, ({ year, fields }: { year?: AcademicYear; fields: YearFields }) =>
    year ? academicYearsApi.update(year, fields) : academicYearsApi.create(institutionId, fields),
  );
}

export function useMakeCurrentYear(institutionId: string) {
  return useYearChange(institutionId, (year: AcademicYear) => academicYearsApi.makeCurrent(year));
}

export function useDeactivateYear(institutionId: string) {
  return useYearChange(institutionId, (year: AcademicYear) => academicYearsApi.deactivate(year.id));
}
