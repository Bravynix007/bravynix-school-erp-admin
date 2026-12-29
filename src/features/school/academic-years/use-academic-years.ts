'use client';

import { useQuery } from '@tanstack/react-query';
import { useListChange } from '../use-list-change';
import { academicYearsApi } from './academic-years-api';
import type { AcademicYear, YearFields } from './types';

const yearsKey = (institutionId: string) => ['school', 'academic-years', institutionId] as const;

export function useAcademicYears(institutionId: string) {
  return useQuery({
    queryKey: yearsKey(institutionId),
    queryFn: () => academicYearsApi.list(institutionId),
  });
}

/** AY-02, or AY-03 when `year` is given. */
export function useSaveAcademicYear(institutionId: string) {
  return useListChange(
    yearsKey(institutionId),
    ({ year, fields }: { year?: AcademicYear; fields: YearFields }) =>
      year ? academicYearsApi.update(year, fields) : academicYearsApi.create(institutionId, fields),
  );
}

export function useMakeCurrentYear(institutionId: string) {
  return useListChange(yearsKey(institutionId), (year: AcademicYear) => academicYearsApi.makeCurrent(year));
}

export function useDeactivateYear(institutionId: string) {
  return useListChange(yearsKey(institutionId), (year: AcademicYear) => academicYearsApi.deactivate(year.id));
}
