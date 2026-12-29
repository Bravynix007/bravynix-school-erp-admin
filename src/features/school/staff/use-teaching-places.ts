'use client';

import { useAcademicYears } from '../academic-years/use-academic-years';
import { useSectionOptions } from '../section-options';
import type { CardRead } from './read-card';

/**
 * The academic years and the sections of the home Institution, which the class teacher and the teaching choose from
 * (STF-09, ASG-02).
 */
export function useTeachingPlaces(institutionId: string) {
  const years = useAcademicYears(institutionId);
  const options = useSectionOptions(institutionId);
  const ready = years.data !== undefined && options.ready;
  const read: CardRead = {
    ready,
    error: ready ? null : years.isError && !years.data ? years.error : options.error,
    stale: years.isError,
    retry: () => {
      if (years.isError) void years.refetch();
      options.retry();
    },
  };
  return { read, years: years.data ?? [], sections: options.sections };
}

/** The year to show: the one chosen, else the current one, else the first. */
export function shownYear(years: { id: string; isCurrent: boolean }[], chosen: string): string {
  const year = years.find((one) => one.id === chosen) ?? years.find((one) => one.isCurrent) ?? years[0];
  return year?.id ?? '';
}
