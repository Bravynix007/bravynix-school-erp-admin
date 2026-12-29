import type { Route } from 'next';

/** The sections of one class. Both IDs, as no endpoint reads one class: it is found in its Institution's list. */
export const sectionsHref = (institutionId: string, classId: string) =>
  `/school/classes/sections?institution=${institutionId}&class=${classId}` as Route;

/** The week of one section, which an Owner or an Institution Admin arranges. */
export const sectionTimetableHref = (institutionId: string, classId: string, sectionId: string) =>
  `/school/classes/timetable?institution=${institutionId}&class=${classId}&section=${sectionId}` as Route;
