import type { Route } from 'next';

/** The sections of one class. Both IDs, as no endpoint reads one class: it is found in its Institution's list. */
export const sectionsHref = (institutionId: string, classId: string) =>
  `/school/classes/sections?institution=${institutionId}&class=${classId}` as Route;
