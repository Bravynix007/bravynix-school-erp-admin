import type { ErrorWords } from '../errors';

/** The codes SEC-01 to SEC-04 add to the usual ones (API design 10.4j). */
export const SECTION_ERRORS: ErrorWords = {
  DUPLICATE: 'errorSectionDuplicate',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
  HAS_STUDENTS: 'errorSectionHasStudents',
  NOT_FOUND: 'errorSectionNotFound',
};

/** Reading a class's sections, or adding one, can only miss the class. */
export const OF_CLASS_ERRORS: ErrorWords = { ...SECTION_ERRORS, NOT_FOUND: 'errorClassNotFound' };

/** Under a field: a taken name and a taken section are told apart. */
export const sectionFieldWords = (field: string): ErrorWords => ({
  ...SECTION_ERRORS,
  DUPLICATE: field === 'displayName' ? 'errorSectionNameTaken' : 'errorSectionTaken',
});
