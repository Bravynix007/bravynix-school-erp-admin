import type { ErrorWords } from '../errors';

/** What FEE-01 to FEE-06 can be refused for (API design 10.17, 10.18), in the app's words. */
export const FEE_ERRORS: ErrorWords = {
  FEE_STRUCTURE_EXISTS: 'errorFeeStructureExists',
  DUPLICATE_CATEGORY: 'errorFeeDuplicateCategory',
  FEE_STRUCTURE_IN_USE: 'errorFeeStructureInUse',
  SECTION_NOT_IN_CLASS: 'errorSectionNotInClass',
  INSTALMENT_DATE_OUTSIDE_YEAR: 'errorFeeInstalmentOutsideYear',
  INSTALMENT_DATES_NOT_ASCENDING: 'errorFeeInstalmentsNotAscending',
  WOULD_OVERPAY: 'errorFeeWouldOverpay',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
  CURRENT_YEAR_REQUIRED: 'errorCurrentYearRequired',
  NOT_FOUND: 'errorFeeNotFound',
};

/** A student's fees and their receipts (FEE-07, FEE-15). A teacher is told the page is not theirs (PRD 8.3). */
export const STUDENT_FEE_ERRORS: ErrorWords = {
  FORBIDDEN: 'feesTabNotAuthorized',
  NOT_FOUND: 'errorFeeStudentNotFound',
  FILE_NOT_READY: 'errorFeeReceiptNotReady',
};
