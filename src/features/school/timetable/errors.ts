import type { ErrorWords } from '../errors';

/** What TT-01 is refused for (API design 9.7). */
export const WEEK_ERRORS: ErrorWords = {
  NOT_ASSIGNED: 'errorTimetableNotAssigned',
  CURRENT_YEAR_REQUIRED: 'errorTimetableNoYear',
  NOT_FOUND: 'errorTimetableNotFound',
};

/** What TT-02 to TT-04 are refused for (API design 9.7, 12.6). */
export const ENTRY_ERRORS: ErrorWords = {
  ...WEEK_ERRORS,
  SECTION_SLOT_TAKEN: 'errorTimetableSlotTaken',
  TEACHER_DOUBLE_BOOKED: 'errorTimetableTeacherBusy',
  INVALID_SLOT: 'errorTimetableInvalidSlot',
  SUBJECT_NOT_TAUGHT: 'errorTimetableSubjectNotTaught',
  STAFF_NOT_AT_INSTITUTION: 'errorTimetableTeacherElsewhere',
  STAFF_BLOCKED: 'errorTimetableTeacherBlocked',
};

/** A subject or a teacher taken out of use while the form was open. */
export const ENTRY_FIELD_ERRORS: ErrorWords = { REFERENCE_INACTIVE: 'errorReferenceInactive' };
