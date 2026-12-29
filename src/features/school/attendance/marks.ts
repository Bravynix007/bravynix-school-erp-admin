import type { StatusTone } from '@/components/ui/status-chip';
import type { WordKey } from '@/words/words';
import type { ErrorWords } from '../errors';
import type { Mark } from './types';

/** How each mark is named, lettered and coloured, as the app has them. */
export const MARKS: {
  mark: Mark;
  word: WordKey;
  short: WordKey;
  tone: Exclude<StatusTone, 'neutral'>;
  chosen: string;
}[] = [
  {
    mark: 1,
    word: 'attendanceMarkPresent',
    short: 'attendanceMarkPresentShort',
    tone: 'success',
    chosen: 'border-success bg-success',
  },
  {
    mark: 2,
    word: 'attendanceMarkAbsent',
    short: 'attendanceMarkAbsentShort',
    tone: 'error',
    chosen: 'border-error bg-error',
  },
  {
    mark: 3,
    word: 'attendanceMarkLate',
    short: 'attendanceMarkLateShort',
    tone: 'warning',
    chosen: 'border-warning bg-warning',
  },
  {
    mark: 4,
    word: 'attendanceMarkHalfDay',
    short: 'attendanceMarkHalfDayShort',
    tone: 'warning',
    chosen: 'border-warning bg-warning',
  },
  {
    mark: 5,
    word: 'attendanceMarkLeave',
    short: 'attendanceMarkLeaveShort',
    tone: 'info',
    chosen: 'border-info bg-info',
  },
];

/** What ATT-01 and ATT-09 are refused for (API design 10.10). */
export const REGISTER_ERRORS: ErrorWords = {
  NOT_FOUND: 'errorAttendanceNotFound',
  NOT_ASSIGNED: 'errorAttendanceNotAssigned',
  CURRENT_YEAR_REQUIRED: 'errorAttendanceNoYear',
  DATE_IN_FUTURE: 'errorAttendanceFuture',
  DATE_OUTSIDE_CURRENT_YEAR: 'errorAttendanceOutsideYear',
  DATE_IS_HOLIDAY: 'errorAttendanceHoliday',
  ATTENDANCE_ALREADY_SUBMITTED: 'errorAttendanceTaken',
  ROSTER_CHANGED: 'errorAttendanceRosterChanged',
  STUDENT_NOT_IN_SECTION: 'errorAttendanceNotInSection',
  VERSION_CONFLICT: 'errorAttendanceVersion',
  SESSION_VOIDED: 'errorAttendanceVoided',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
};

/** As for the roll, except that 403 to an action is a teacher correcting a register of an earlier year. */
export const ACTION_ERRORS: ErrorWords = { ...REGISTER_ERRORS, FORBIDDEN: 'errorAttendanceOlderYear' };

/** Refusals that say the section may no longer be one to choose: the list of them is read again. */
export const SECTION_GONE = new Set(['NOT_FOUND', 'REFERENCE_INACTIVE']);

/** Refusals that say the roll on screen is out of date: it is read again, and they are shown over it. */
export const OUT_OF_DATE = new Set([
  'ROSTER_CHANGED',
  'STUDENT_NOT_IN_SECTION',
  'ATTENDANCE_ALREADY_SUBMITTED',
  'VERSION_CONFLICT',
  'SESSION_VOIDED',
]);
