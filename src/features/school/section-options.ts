'use client';

import { useQueries } from '@tanstack/react-query';
import { useClasses } from './classes/use-classes';
import { sectionsQuery } from './sections/use-sections';

/** A section to choose from, or to name a student's place by: "Class 5 · A". */
export interface SectionChoice {
  id: string;
  classId: string;
  name: string;
}

/** A section named with its class: "Class 5 · A". */
export const sectionName = (className: string, section: string) => `${className} · ${section}`;

/**
 * The classes of an Institution that have sections, and the sections of all of them, for the screens that pick a class
 * and a section (PRD 6.5). One read of the classes and one of each such class.
 */
export function useSectionOptions(institutionId: string) {
  const classes = useClasses(institutionId);
  const withSections = (classes.data ?? []).filter((schoolClass) => schoolClass.sectionCount > 0);
  const sections = useQueries({
    queries: withSections.map((schoolClass) => sectionsQuery(institutionId, schoolClass.id)),
  });
  const failed = [classes, ...sections].filter((query) => query.isError && !query.data);
  const ready = classes.data !== undefined && sections.every((query) => query.data !== undefined);
  return {
    classes: withSections.map(({ id, displayName }) => ({ id, name: displayName })),
    sections: withSections.flatMap((schoolClass, index) =>
      (sections[index]?.data ?? []).map((section): SectionChoice => ({
        id: section.id,
        classId: schoolClass.id,
        name: sectionName(schoolClass.displayName, section.displayName),
      })),
    ),
    /** Everything is read: a section that is not listed is no longer offered. */
    ready,
    error: failed[0]?.error ?? null,
    retry: () => failed.forEach((query) => void query.refetch()),
  };
}
