/** One period of an Institution's school day in an academic year (API design 9.4). Times are `HH:MM`, 24 hours. */
export interface TimeSlot {
  id: string;
  institutionId: string;
  academicYearId: string;
  /** 1 to 30, unique among the year's active periods, and fixed once the period is added. */
  periodNo: number;
  /** What the school calls it ("Lunch"), when it has a name beyond its number. */
  label: string | null;
  startTime: string;
  endTime: string;
  /** A break such as lunch, which no lesson is given in. Fixed once the period is added. */
  isBreak: boolean;
  version: number;
}

/** What the form holds, as typed. */
export interface TimeSlotFields {
  periodNo: string;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
}
