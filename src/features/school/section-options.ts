'use client';

import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';
import { useClasses } from './classes/use-classes';
import { sectionsQuery } from './sections/use-sections';

/** A section to choose from, or to name a student's place by: "Class 5 · A". */
export interface SectionChoice {
  id: string;
  classId: string;
  name: string;
  /** The section's own name, for a list beside which the class is already chosen. */
  ownName: string;
}

/** A section named with its class: "Class 5 · A". */
export const sectionName = (className: string, section: string) => `${className} · ${section}`;

/**
 * The classes of an Institution that have sections, and the sections of all of them, for the screens that pick a class
 * and a section (PRD 6.5). One read of the classes and one of each such class. Once all have been read, a screen is
 * not sent back to loading or to an error: a class added meanwhile gets its sections when their read arrives, and one
 * whose read fails is offered without them.
 */
export function useSectionOptions(institutionId: string) {
  const classes = useClasses(institutionId);
  const withSections = (classes.data ?? []).filter((schoolClass) => schoolClass.sectionCount > 0);
  const sections = useQueries({
    queries: withSections.map((schoolClass) => sectionsQuery(institutionId, schoolClass.id)),
  });
  const failed = [classes, ...sections].filter((query) => query.isError && !query.data);
  const complete = classes.data !== undefined && sections.every((query) => query.data !== undefined);
  // The Institution whose classes and sections have all been read.
  const [readOf, setReadOf] = useState<string | null>(null);
  if (complete && readOf !== institutionId) setReadOf(institutionId);
  const ready = complete || (classes.data !== undefined && readOf === institutionId);
  return {
    classes: withSections.map(({ id, displayName }) => ({ id, name: displayName })),
    sections: withSections.flatMap((schoolClass, index) =>
      (sections[index]?.data ?? []).map((section): SectionChoice => ({
        id: section.id,
        classId: schoolClass.id,
        name: sectionName(schoolClass.displayName, section.displayName),
        ownName: section.displayName,
      })),
    ),
    /** Everything has been read: a section that is not listed is no longer offered. */
    ready,
    error: ready ? null : (failed[0]?.error ?? null),
    retry: () => Promise.all(failed.map((query) => query.refetch())),
  };
}
