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
