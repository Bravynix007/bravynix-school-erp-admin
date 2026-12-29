/** One exam name of an Institution's academic year (API design 10.4). Dates are school days, `YYYY-MM-DD`. */
export interface Exam {
  id: string;
  institutionId: string;
  academicYearId: string;
  name: string;
  /** 1 to 6; see `EXAM_TYPES`. */
  examType: number;
  startDate: string;
  endDate: string;
  /** When the datesheet was published to parents and teachers; null until it is. */
  datesheetPublishedAt: string | null;
  version: number;
}

/** What an exam is added or changed with. */
export interface ExamFields {
  name: string;
  examType: number;
  startDate: string;
  endDate: string;
}

/** A staff member named on a paper: its subject teacher, or the one who invigilates. */
export interface PaperStaff {
  id: string;
  displayName: string;
}

/**
 * One paper of an exam's datesheet (API design 9.8, EXM-05): a subject of one section on one day, from a time to a
 * time (`HH:MM`), with its marks, and who marks and who watches it.
 */
export interface ExamPaper {
  id: string;
  examId: string;
  sectionId: string;
  sectionName: string | null;
  className: string | null;
  subject: { id: string; name: string };
  examDate: string;
  startTime: string;
  endTime: string;
  roomName: string | null;
  maxMarks: number;
  passingMarks: number;
  subjectTeacher: PaperStaff | null;
  invigilator: PaperStaff | null;
  version: number;
}

/** What a paper is added or changed with; `null` is no room, teacher or invigilator. */
export interface PaperDetails {
  examDate: string;
  startTime: string;
  endTime: string;
  maxMarks: number;
  passingMarks: number;
  roomName: string | null;
  subjectTeacherStaffMemberId: string | null;
  invigilatorStaffMemberId: string | null;
}
