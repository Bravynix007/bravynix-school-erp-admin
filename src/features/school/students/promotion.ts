import type { SectionChoice } from '../section-options';
import type { AcademicYear } from '../academic-years/types';

/** Where promoted students go: all three, chosen or not yet ('' until then). */
export interface PromotionPlace {
  yearId: string;
  classId: string;
  sectionId: string;
}

/** The years that begin after the one the students are in, earliest first: all a promotion can go to (PRM-01). */
export function laterYears(years: AcademicYear[], fromYearId: string): AcademicYear[] {
  const from = years.find((year) => year.id === fromYearId);
  return years
    .filter((year) => !from || year.startDate > from.startDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/**
 * What a promotion from a class most likely goes to: the next year and the next class, the same class when it is the
 * last. No section: that is for the person to say.
 */
export function likelyTarget(
  years: AcademicYear[],
  classes: { id: string }[],
  fromYearId: string,
  fromClassId: string,
): PromotionPlace {
  const at = classes.findIndex((one) => one.id === fromClassId);
  const next = at < 0 ? undefined : (classes[at + 1] ?? classes[at]);
  return { yearId: laterYears(years, fromYearId)[0]?.id ?? '', classId: next?.id ?? '', sectionId: '' };
}

/** The sections of one class, out of those of an Institution. */
export const sectionsOf = (sections: SectionChoice[], classId: string) =>
  sections.filter((section) => section.classId === classId);
