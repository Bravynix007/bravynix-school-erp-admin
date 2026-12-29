import type { Translate, WordKey } from '@/words/words';
import type { ErrorWords } from '../errors';

/** The codes STU-02 and STU-04 add to the usual ones (API design 10.6). */
export const STUDENT_ERRORS: ErrorWords = {
  ADMISSION_NO_TAKEN: 'errorAdmissionNoTaken',
  ROLL_NUMBER_TAKEN: 'errorRollNumberTaken',
  AADHAAR_DUPLICATE_IN_INSTITUTION: 'errorAadhaarDuplicateInInstitution',
  ROLE_CONFLICT: 'errorGuardianRoleConflict',
  SECTION_NOT_IN_CLASS: 'errorSectionNotInClass',
  YEAR_NOT_ACTIVE: 'errorStudentYearNotActive',
  INACTIVE_SECTION: 'errorInactiveSection',
  INVALID_AADHAAR: 'errorAadhaarInvalid',
  PRIMARY_GUARDIAN_REQUIRED: 'errorPrimaryGuardianRequired',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
};

/** The second looks a write can ask for; one this version does not know is left out. */
const STUDENT_WARNINGS: Partial<Record<string, WordKey>> = {
  SECTION_OVER_CAPACITY: 'studentWarnOverCapacity',
  AADHAAR_EXISTS_IN_SOCIETY: 'studentWarnAadhaarElsewhere',
};

/** A sentence for each second look the server asked for. */
export function warningLines(t: Translate, warnings: string[]): string[] {
  return warnings.flatMap((code) => {
    const word = STUDENT_WARNINGS[code];
    return word ? [t(word as 'errorGeneric')] : [];
  });
}
