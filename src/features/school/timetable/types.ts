/** A lesson or a break of a section's week (API design 9.7). */
export interface TimetableEntry {
  id: string;
  sectionId: string;
  /** The section and its class, as a teacher's week names them. */
  sectionName: string | null;
  className: string | null;
  /** 1 Monday to 6 Saturday. */
  dayOfWeek: number;
  timeSlot: {
    id: string;
    periodNo: number;
    label: string | null;
    /** `HH:MM`, 24 hours. */
    startTime: string;
    endTime: string;
  };
  isBreak: boolean;
  /** Both are null for a break. */
  subject: { id: string; name: string } | null;
  teacher: { id: string; displayName: string } | null;
  version: number;
}

/** What an entry is set to (TT-02, TT-03). A break names no subject and no teacher. */
export interface EntryInput {
  dayOfWeek: number;
  timeSlotId: string;
  isBreak: boolean;
  subjectId: string;
  staffMemberId: string;
}
