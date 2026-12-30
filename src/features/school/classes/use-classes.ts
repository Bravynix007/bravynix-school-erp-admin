'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { FRESH_FOR_MS, MASTERS_KEY } from '../masters/use-masters';
import { useListChange } from '../use-list-change';
import { allClassChoices, classChoices } from './class-choices';
import { classesApi } from './classes-api';
import type { ClassFields, SchoolClass } from './types';

/** The classes and sections of every Institution, for a change that moves students between them. */
export const CLASSES_KEY = ['school', 'classes'] as const;
/** Everything read for an Institution's classes starts with this, so one change reads it all again. */
export const classesKey = (institutionId: string) => [...CLASSES_KEY, institutionId] as const;

/** An empty `institutionId` reads nothing. */
export function useClasses(institutionId: string) {
  return useQuery({
    queryKey: classesKey(institutionId),
    queryFn: () => classesApi.list(institutionId),
    enabled: institutionId !== '',
  });
}

/** Asked afresh each time: a category may have been ticked on the Institution since. */
export function useClassChoices(institutionId: string, wanted = true) {
  return useQuery({
    queryKey: [...classesKey(institutionId), 'choices'],
    queryFn: wanted ? () => classChoices(institutionId) : skipToken,
    refetchOnMount: 'always',
  });
}

/** Every predefined class, for a choice that is not of one Institution's. */
export function useAllClassChoices() {
  return useQuery({
    queryKey: [...MASTERS_KEY, 'all-classes'],
    queryFn: allClassChoices,
    staleTime: FRESH_FOR_MS,
  });
}

/** CLS-02, or CLS-04 when `schoolClass` is given. */
export function useSaveClass(institutionId: string) {
  return useListChange(
    classesKey(institutionId),
    ({ schoolClass, fields }: { schoolClass?: SchoolClass; fields: ClassFields }) =>
      schoolClass ? classesApi.update(schoolClass, fields) : classesApi.create(institutionId, fields),
  );
}

export function useAddClasses(institutionId: string) {
  return useListChange(classesKey(institutionId), (predefinedClassIds: string[]) =>
    classesApi.createMany(institutionId, predefinedClassIds),
  );
}

export function useDeactivateClass(institutionId: string) {
  return useListChange(classesKey(institutionId), (schoolClass: SchoolClass) =>
    classesApi.deactivate(schoolClass.id),
  );
}
