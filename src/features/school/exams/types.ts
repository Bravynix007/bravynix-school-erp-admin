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

/** A paper of a teacher's own duties (EXM-10): its exam, and what the teacher does on it. */
export interface MyPaper extends ExamPaper {
  exam: { id: string; name: string };
  duties: ('subjectTeacher' | 'invigilator')[];
}

/** Where a marks sheet stands (API design 10.15); a paper with no sheet yet has none. */
export const SHEET_STATUS = { cancelled: 0, draft: 1, submitted: 2, locked: 3 } as const;

/** One student's mark: Absent with no marks, or marks. A save replaces the line whole, so `remarks` goes back. */
export interface MarksLine {
  studentEnrolmentId: string;
  isAbsent: boolean;
  obtainedMarks: number | null;
  remarks: string | null;
}

/** A student on the paper's roll: one placed in the section on the day of the paper. */
export interface SheetStudent {
  studentEnrolmentId: string;
  studentId: string;
  rollNumber: string;
  firstName: string;
  lastName: string | null;
  photoFileId: string | null;
}

/** A paper's marks sheet with its roll (EXM-11); `sheet` is null until the first save. */
export interface MarksSheet {
  sheet: {
    id: string;
    version: number;
    sheetStatus: number;
    /** "Verified By": the admin who locked it. */
    lockedBy: { displayName: string } | null;
  } | null;
  paper: { id: string; examId: string; sectionId: string; maxMarks: number; passingMarks: number };
  roster: SheetStudent[];
  lines: MarksLine[];
}

/** A sheet as the list of them shows it (EXM-17): its paper and exam, who entered and sent it, and how many it holds. */
export interface SheetSummary {
  id: string;
  institutionId: string;
  sheetStatus: number;
  exam: { id: string; name: string };
  paper: {
    id: string;
    subject: { id: string; name: string };
    sectionName: string | null;
    className: string | null;
    examDate: string;
  };
  enteredBy: { displayName: string } | null;
  submittedAt: string | null;
  submittedBy: { displayName: string } | null;
  /** Students with a line, marks or Absent, and how many of those were Absent. */
  studentCount: number;
  absentCount: number;
}

/** One paper of a section as its results list it (EXM-19); `sheetStatus` is null with no live marks sheet. */
export interface ResultPaper {
  id: string;
  subject: { id: string; name: string };
  maxMarks: number;
  sheetStatus: number | null;
}

/** A student's mark on one paper: Absent with no marks, or marks. */
export interface ResultMark {
  examPaperId: string;
  isAbsent: boolean;
  obtainedMarks: number | null;
}

/** A student of the section with what the marks come to; after `marks`, empty until there is a mark. */
export interface ResultStudent {
  studentId: string;
  rollNumber: string;
  firstName: string;
  lastName: string | null;
  photoFileId: string | null;
  totalObtained: number;
  totalMax: number;
  percentage: number | null;
  gradeName: string | null;
  isPassed: boolean | null;
  marks: ResultMark[];
}

/** A section's results as the marks stand now (EXM-19). */
export interface SectionResult {
  papers: ResultPaper[];
  students: ResultStudent[];
}

/** What stands in the way of publishing; `papers` are those not yet verified. */
export interface Blocker {
  code: string;
  papers?: { examPaperId: string; subject: { id: string; name: string }; sheetStatus: number | null }[];
}

/** What publishing a section's result would publish (EXM-20). */
export interface ResultPreview {
  totalStudents: number;
  passedStudents: number;
  classAveragePercentage: number | null;
  /** The result that parents can see, until it is withdrawn. */
  publication: { id: string; publishedAt: string } | null;
  blockers: Blocker[];
}

/** One subject of a result card: the marks, or Absent, and who verified them once the paper is locked. */
export interface SubjectResult {
  subject: string;
  maxMarks: number;
  obtainedMarks: number | null;
  isAbsent: boolean;
  verifiedBy: string | null;
}

/** A student's result of one exam; `publishedAt` is null for one that parents do not see yet. */
export interface ResultCard {
  exam: { id: string; name: string };
  publishedAt: string | null;
  totalObtained: number;
  totalMax: number;
  percentage: number;
  gradeName: string | null;
  isPassed: boolean;
  subjects: SubjectResult[];
}

/** A student's results of one year, and the years of the Institution to choose among (EXM-23). */
export interface StudentResults {
  years: { id: string; name: string; isCurrent: boolean }[];
  results: ResultCard[];
}
