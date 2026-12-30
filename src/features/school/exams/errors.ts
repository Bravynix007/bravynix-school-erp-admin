import type { ErrorWords } from '../errors';

/** The codes EXM-01 to EXM-04 add to the usual ones (API design 10.4). */
export const EXAM_ERRORS: ErrorWords = {
  DUPLICATE: 'errorExamDuplicate',
  PAPER_OUTSIDE_EXAM: 'errorExamPaperOutside',
  EXAM_IN_USE: 'errorExamInUse',
  CURRENT_YEAR_REQUIRED: 'errorCurrentYearRequired',
  REFERENCE_INACTIVE: 'errorExamYearInactive',
  NOT_FOUND: 'errorExamNotFound',
};

/** Under a field: a taken name and a day outside the year are said in the app's words. */
export function examFieldWords(field: string): ErrorWords {
  if (field === 'startDate') return { OUT_OF_RANGE: 'errorExamStartOutside' };
  if (field === 'endDate') return { OUT_OF_RANGE: 'errorExamEndOutside' };
  return EXAM_ERRORS;
}
