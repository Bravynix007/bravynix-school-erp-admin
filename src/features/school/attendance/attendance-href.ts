import type { Route } from 'next';

/** The register of a section on a day, at the Institution it belongs to. */
export const registerHref = (institutionId: string, sectionId: string, date: string) =>
  `/school/attendance?${new URLSearchParams({ institution: institutionId, section: sectionId, date })}` as Route;
