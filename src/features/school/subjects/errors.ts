import type { ErrorWords } from '../errors';

/** The codes SUB-01 to SUB-04 add to the usual ones (API design 10.4i). */
export const SUBJECT_ERRORS: ErrorWords = {
  DUPLICATE: 'errorSubjectDuplicate',
  NOT_FOUND: 'errorSubjectNotFound',
};

/** Under a field, a taken name and a taken code are each said as such. */
export const subjectFieldWords = (field: string): ErrorWords => ({
  DUPLICATE: field === 'name' ? 'errorSubjectNameTaken' : 'errorSubjectCodeTaken',
});
