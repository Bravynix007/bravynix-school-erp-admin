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

/** The codes that changing what a member can do adds: nothing can be given to a blocked one (API design 10.5). */
export const STAFF_ACCESS_ERRORS: ErrorWords = { ...STAFF_ERRORS, STAFF_BLOCKED: 'errorStaffBlocked' };
