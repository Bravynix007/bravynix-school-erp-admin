import type { ErrorWords } from '../errors';

/** The codes INS-02, INS-04 and INS-05 add to the usual ones (API design 10.4c). */
export const INSTITUTION_ERRORS: ErrorWords = {
  DUPLICATE: 'errorInstitutionDuplicate',
  CATEGORY_IN_USE: 'errorCategoryInUse',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
  NOT_FOUND: 'errorInstitutionNotFound',
};

/** What the upload (API design 15.1) and INS-11 add, for a logo that could not be saved. */
export const LOGO_ERRORS: ErrorWords = {
  FILE_EMPTY: 'errorFileEmpty',
  FILE_TOO_LARGE: 'errorFileTooLarge',
  FILE_TYPE_NOT_ALLOWED: 'errorFileTypeNotAllowed',
  FILE_CHECK_FAILED: 'errorFileCheckFailed',
  UPLOAD_NOT_FOUND: 'errorFileNotArrived',
  UPLOAD_FAILED: 'errorFileRefused',
  VALIDATION_FAILED: 'errorLogoNotUsable',
  NOT_FOUND: 'errorFileSchoolNotFound',
};
