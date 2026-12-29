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
  /** Set exactly when `scope` is an Institution. */
  institutionId: string | null;
  /** Whether the person may change or delete it: an Owner any, an Admin those of their Institution. */
  canEdit: boolean;
  version: number;
}

/**
 * Everything the form of an event holds, as EVT-02 and EVT-04 take it: a field left empty is `null`, which clears it
 * on a change, and an event that is no holiday says none.
 */
export interface EventFields {
  title: string;
  startDate: string;
  endDate: string;
  durationLabel: string;
  description: string | null;
  venue: string | null;
  audience: Audience;
  presetImageCode: string | null;
  /** A Ready event picture; never together with a preset. */
  imageFileId: string | null;
  isHoliday: boolean;
  holidayType: HolidayType | null;
  holidayForStudents: boolean;
  holidayForStaff: boolean;
  /** Left out of a change to keep the stored classes. */
  holidayPredefinedClassIds?: string[];
}

/** Where an event belongs: the Institution is named exactly when the scope is one. */
export interface EventPlace {
  scope: EventScope;
  institutionId?: string;
}
