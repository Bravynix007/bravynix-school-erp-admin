/** The five marks, as the API numbers them (API design 10.10): 1 Present, 2 Absent, 3 Late, 4 Half day, 5 Leave. */
export type Mark = 1 | 2 | 3 | 4 | 5;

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
