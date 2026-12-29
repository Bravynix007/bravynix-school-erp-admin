/** The five marks, as the API numbers them (API design 10.10): 1 Present, 2 Absent, 3 Late, 4 Half day, 5 Leave. */
export type Mark = 1 | 2 | 3 | 4 | 5;

/** A day of a student's month (API design 10.13). A status this version does not know is shown as not marked. */
export type DayStatus =
  'present' | 'absent' | 'late' | 'half_day' | 'leave' | 'holiday' | 'not_marked' | 'not_enrolled';

export interface CalendarDay {
  /** `YYYY-MM-DD`. */
  date: string;
  dayStatus: DayStatus;
  isWeekend: boolean;
  holidayTitle: string | null;
}

/** ATT-07: a month of one student. A percentage is null when no day was marked. */
export interface StudentMonth {
  /** `YYYY-MM`. */
  month: string;
  summary: {
    presentDays: number;
    absentDays: number;
    lateDays: number;
    halfDays: number;
    leaveDays: number;
    holidays: number;
    notMarkedDays: number;
    attendancePercentage: number | null;
  };
  yearToDate: { attendancePercentage: number | null };
  days: CalendarDay[];
}

/** ATT-08: one day of one student, and who marked it. */
export interface StudentDay extends CalendarDay {
  section: { id: string; name: string | null; className: string | null } | null;
  markedBy: { displayName: string } | null;
  markedAt: string | null;
  lastCorrectedAt: string | null;
}

/** ATT-09: a class of an Institution and its sections, every one of which the person may open. */
export interface AttendanceClass {
  classId: string;
  className: string;
  sections: { id: string; displayName: string }[];
}

export interface RosterStudent {
  studentId: string;
  studentEnrolmentId: string;
  rollNumber: string;
  firstName: string;
  lastName: string | null;
  photoFileId: string | null;
  attendanceStatus: Mark;
}

/** ATT-01: a section's students on a day, and what may be done with the day. */
export interface Roster {
  isHoliday: boolean;
  holidayTitle: string | null;
  canMark: boolean;
  existingSession: {
    id: string;
    version: number;
    submittedBy: { displayName: string };
    submittedAt: string;
  } | null;
  students: RosterStudent[];
}

export interface MarkChange {
  studentEnrolmentId: string;
  attendanceStatus: Mark;
}

/** ATT-02: the students who are not Present; one left out was Present. */
export interface NewRegister {
  sectionId: string;
  attendanceDate: string;
  rosterCount: number;
  exceptions: MarkChange[];
}
