'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useListChange } from '../use-list-change';
import { academicYearsApi } from './academic-years-api';
import type { AcademicYear, YearFields } from './types';

export const yearsKey = (institutionId: string) => ['school', 'academic-years', institutionId] as const;

/**
 * Every list the server reads for the current year of an Institution is kept under this key: a change of the years
 * can make another one current, and what was read for the old one is then thrown away, not shown and read over.
 */
export const currentYearKey = (institutionId: string) => ['school', 'current-year', institutionId] as const;

function useYearChange<T>(institutionId: string, change: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useListChange(yearsKey(institutionId), async (input: T) => {
    try {
      return await change(input);
    } finally {
      queryClient.removeQueries({ queryKey: currentYearKey(institutionId) });
    }
  });
}

export function useAcademicYears(institutionId: string, { enabled = true } = {}) {
  return useQuery({
    queryKey: yearsKey(institutionId),
    queryFn: () => academicYearsApi.list(institutionId),
    enabled,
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
