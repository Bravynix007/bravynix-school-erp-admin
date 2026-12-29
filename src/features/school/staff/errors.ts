import type { ErrorWords } from '../errors';

/** The codes STF-03 and STF-05 add to the usual ones (API design 10.5). */
export const STAFF_ERRORS: ErrorWords = {
  CANNOT_ACT_ON_SELF: 'errorCannotActOnSelf',
  NOT_FOUND: 'errorStaffNotFound',
};
