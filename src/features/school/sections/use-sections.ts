'use client';

import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { classesKey } from '../classes/use-classes';
import { useListChange } from '../use-list-change';
import { sectionsApi } from './sections-api';
import type { Section, SectionFields } from './types';

/*
 * The sections are kept under their Institution's classes, so a change reads both again: a class shows how many
 * sections it has.
 */

/** A teacher is refused a class in which they have no section (API design 10.4j): they have none of them. */
async function sectionsOf(classId: string): Promise<Section[]> {
  try {
    return await sectionsApi.list(classId);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_ASSIGNED') return [];
    throw error;
  }
}

/** What reads the sections of one class, for one query or many. */
export const sectionsQuery = (institutionId: string, classId: string) => ({
  queryKey: [...classesKey(institutionId), 'sections', classId],
  queryFn: () => sectionsOf(classId),
});

export function useSections(institutionId: string, classId: string) {
  return useQuery(sectionsQuery(institutionId, classId));
}

/** SEC-02, or SEC-03 when `section` is given. */
export function useSaveSection(institutionId: string, classId: string) {
  return useListChange(
    classesKey(institutionId),
    ({ section, fields }: { section?: Section; fields: SectionFields }) =>
      section ? sectionsApi.update(section, fields) : sectionsApi.create(classId, fields),
  );
}

export function useDeactivateSection(institutionId: string) {
  return useListChange(classesKey(institutionId), (section: Section) => sectionsApi.deactivate(section.id));
}
