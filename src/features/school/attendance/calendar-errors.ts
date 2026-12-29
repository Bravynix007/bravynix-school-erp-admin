import type { ErrorWords } from '../errors';

/** What ATT-07 and ATT-08 are refused for (API design 10.13). */
export const CALENDAR_ERRORS: ErrorWords = {
  OUTSIDE_ACADEMIC_YEAR: 'errorAttendanceCalendarOutsideYear',
  NOT_ASSIGNED: 'errorAttendanceCalendarNotAssigned',
  NOT_FOUND: 'errorAttendanceCalendarNotFound',
};
