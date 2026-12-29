import type { ErrorWords } from '../errors';

/** The codes that say this student is not one of the teacher's (API design 6.4 D7). */
export const CLASSROOM_ERRORS: ErrorWords = {
  NOT_ASSIGNED: 'errorNotAssigned',
  NOT_FOUND: 'errorStudentProfileNotFound',
};
