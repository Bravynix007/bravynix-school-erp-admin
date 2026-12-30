import { ApiError } from '@/lib/api/api-error';
import type { WordKey } from '@/words/words';
import type { ErrorWords } from '../errors';

/** The codes EXM-01 to EXM-04 add to the usual ones (API design 10.4). */
export const EXAM_ERRORS: ErrorWords = {
  DUPLICATE: 'errorExamDuplicate',
  PAPER_OUTSIDE_EXAM: 'errorExamPaperOutside',
  EXAM_IN_USE: 'errorExamInUse',
  CURRENT_YEAR_REQUIRED: 'errorCurrentYearRequired',
  REFERENCE_INACTIVE: 'errorExamYearInactive',
  NOT_FOUND: 'errorExamNotFound',
};

/** Under a field: a taken name and a day outside the year are said in the app's words. */
export function examFieldWords(field: string): ErrorWords {
  if (field === 'startDate') return { OUT_OF_RANGE: 'errorExamStartOutside' };
  if (field === 'endDate') return { OUT_OF_RANGE: 'errorExamEndOutside' };
  return EXAM_ERRORS;
}

/** What a conflict or a withdrawn choice of EXM-06 and EXM-07 says (API design 10.4, 12.6). */
const PAPER_REFUSALS: ErrorWords = {
  DUPLICATE: 'errorPaperDuplicate',
  PAPER_OVERLAP: 'errorPaperOverlap',
  INVIGILATOR_DOUBLE_BOOKED: 'errorPaperInvigilatorBusy',
  ROOM_TAKEN: 'errorPaperRoomTaken',
  SUBJECT_NOT_TAUGHT: 'errorTimetableSubjectNotTaught',
  STAFF_NOT_AT_INSTITUTION: 'errorPaperStaffElsewhere',
  STAFF_BLOCKED: 'errorPaperStaffBlocked',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
};

/** The codes a datesheet's calls add to the usual ones, EXM-05 to EXM-09. */
export const PAPER_ERRORS: ErrorWords = {
  ...PAPER_REFUSALS,
  DATESHEET_EMPTY: 'errorDatesheetEmpty',
  DATESHEET_PUBLISHED: 'errorDatesheetPublished',
  PAPER_HAS_MARKS: 'errorPaperHasMarks',
  NOT_FOUND: 'errorPaperNotFound',
};

/** For what names the exam and no paper, publishing and adding: what is not found there is the exam. */
export const EXAM_GONE_ERRORS: ErrorWords = { ...PAPER_ERRORS, NOT_FOUND: 'errorExamNotFound' };

const PAPER_OUT_OF_RANGE: Record<string, WordKey> = {
  maxMarks: 'errorPaperMaxMarks',
  passingMarks: 'errorPaperPassingAboveMax',
  endTime: 'errorPaperEndBeforeStart',
  examDate: 'errorPaperDayOutside',
};

/** Under a field of a paper: the conflicts name the field to change. */
export function paperFieldWords(field: string): ErrorWords {
  const range = PAPER_OUT_OF_RANGE[field];
  return range ? { ...PAPER_REFUSALS, OUT_OF_RANGE: range } : PAPER_REFUSALS;
}

/** The codes a section's results add to the usual ones, EXM-19 to EXM-22 (API design 10.16). */
export const RESULT_ERRORS: ErrorWords = {
  ALREADY_PUBLISHED: 'errorResultsAlreadyPublished',
  NO_PAPERS: 'errorResultsNoPapers',
  SHEETS_NOT_LOCKED: 'errorResultsSheetsNotLocked',
  NO_GRADE_BANDS: 'errorResultsNoGradeBands',
  INVALID_STATE: 'errorResultsWithdrawn',
  NOT_FOUND: 'errorResultsNotFound',
};

/** A refusal that takes what is read away, so what was read before is not shown under it. */
export const shut = (error: unknown) =>
  error instanceof ApiError && (error.status === 403 || error.status === 404);

/** The codes a student's result cards add to the usual ones, EXM-23. */
export const STUDENT_RESULT_ERRORS: ErrorWords = {
  CURRENT_YEAR_REQUIRED: 'errorStudentResultsNoYear',
  NOT_ASSIGNED: 'errorStudentResultsNotAssigned',
  NOT_FOUND: 'errorStudentResultsNotFound',
};
