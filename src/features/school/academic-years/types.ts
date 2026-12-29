/** One academic year of an Institution (API design 10.4h). Dates are school days, `YYYY-MM-DD`. */
export interface AcademicYear {
  id: string;
  institutionId: string;
  name: string;
  startDate: string;
  endDate: string;
  /** Exactly one active year of an Institution is current. */
  isCurrent: boolean;
  version: number;
}

/** What a year is added or changed with; a day that is not chosen is empty. */
export interface YearFields {
  name: string;
  startDate: string;
  endDate: string;
}
