/** 1 everyone, 2 students and parents, 3 staff (API design 10.26). */
export type Audience = 1 | 2 | 3;
/** 1 the whole Society, 2 one Institution. */
export type EventScope = 1 | 2;
/** 1 public holiday, 2 vacation, 3 event holiday, 4 optional (PRD 11.4). */
export type HolidayType = 1 | 2 | 3 | 4;

/** One event or holiday, as EVT-01 and EVT-03 answer it. The days are school days, `YYYY-MM-DD`. */
export interface SchoolEvent {
  id: string;
  title: string;
  description: string | null;
  venue: string | null;
  startDate: string;
  endDate: string;
  /** What the creator wrote: "3 Days Holiday". */
  durationLabel: string;
  audience: Audience;
  scope: EventScope;
  presetImageCode: string | null;
  /** The event's own picture, with its public address; never together with a preset. */
  image: { id: string; url: string } | null;
  isHoliday: boolean;
  holidayType: HolidayType | null;
  holidayForStudents: boolean;
  holidayForStaff: boolean;
  /** The predefined classes a holiday is for; empty is every class. */
  holidayPredefinedClassIds: string[];
}
