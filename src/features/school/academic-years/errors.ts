import type { ErrorWords } from '../errors';

/** The codes AY-01 to AY-05 add to the usual ones (API design 10.4h). */
export const YEAR_ERRORS: ErrorWords = {
  DUPLICATE: 'errorYearDuplicate',
  YEAR_OVERLAP: 'errorYearOverlap',
  CURRENT_YEAR_LOCKED: 'errorCurrentYearLocked',
  NOT_FOUND: 'errorYearNotFound',
};
