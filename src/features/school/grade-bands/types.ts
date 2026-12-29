/** One grade of an Institution (API design 9.4): a range of percentages, both ends included, and the grade it gives. */
export interface GradeBand {
  id: string;
  institutionId: string;
  name: string;
  minPercentage: number;
  maxPercentage: number;
  /** 0 to 10, when the school gives one. */
  gradePoint: number | null;
  /** What the grade says in words ("Outstanding"), when the school gives one. */
  description: string | null;
  version: number;
}

/** What the form holds, as typed: the numbers are read when it is sent. */
export interface GradeBandFields {
  name: string;
  minPercentage: string;
  maxPercentage: string;
  gradePoint: string;
  description: string;
}
