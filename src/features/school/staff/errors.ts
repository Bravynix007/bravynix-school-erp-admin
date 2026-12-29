import type { ErrorWords } from '../errors';

/** The codes the staff record's calls (STF-02 to STF-05) add to the usual ones (API design 10.5). */
export const STAFF_ERRORS: ErrorWords = {
  CANNOT_ACT_ON_SELF: 'errorCannotActOnSelf',
  EMPLOYEE_ID_TAKEN: 'errorEmployeeIdTaken',
  DUPLICATE: 'errorStaffDuplicate',
  ROLE_CONFLICT: 'errorRoleConflict',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
  NOT_FOUND: 'errorStaffNotFound',
};

/**
 * The codes of giving a member a section or a subject (STF-09, ASG-02): nothing can be given to a blocked one. The
 * app's sentence names its Settings tab, which the website has not, so this one is the website's own.
 */
export const STAFF_ACCESS_ERRORS: ErrorWords = { ...STAFF_ERRORS, STAFF_BLOCKED: 'webStaffBlocked' };
