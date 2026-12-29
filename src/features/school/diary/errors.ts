import type { ErrorWords } from '../errors';

/** What DIA-01 and DIA-05 are refused for (API design 10.14a). */
export const DIARY_ERRORS: ErrorWords = {
  NOT_ASSIGNED: 'errorDiaryNotAssigned',
  CURRENT_YEAR_REQUIRED: 'errorDiaryNoYear',
  NOT_FOUND: 'errorDiaryNotFound',
  // A section that was closed: DIA-05 says so this way.
  REFERENCE_INACTIVE: 'errorDiaryNotFound',
};

/** What DIA-02 is refused for. */
export const ADD_ERRORS: ErrorWords = {
  ...DIARY_ERRORS,
  NOT_ASSIGNED: 'errorDiaryNotAssignedAdd',
  DATE_IN_FUTURE: 'errorDiaryFuture',
  DATE_TOO_OLD: 'errorDiaryTooOld',
  DATE_OUTSIDE_CURRENT_YEAR: 'errorDiaryOutsideYear',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
};

/** What DIA-03 and DIA-04 are refused for: a 404 is an entry already removed. */
export const CHANGE_ERRORS: ErrorWords = {
  ...ADD_ERRORS,
  NOT_ASSIGNED: 'errorDiaryNotAssignedChange',
  NOT_FOUND: 'errorDiaryEntryGone',
};
