/** Who an announcement goes to (API design 10.23, PRD 7.17). */
export const AUDIENCE = {
  all: 1,
  teachers: 2,
  students: 3,
  /** The students of one section: a teacher's, for a section they lead or teach. */
  section: 4,
  /** "Notify Asha", from a student's profile. */
  student: 5,
  /** "Notify Mr Rao", from a teacher's profile. */
  staffMember: 6,
} as const;

/** ANN-02: what the caller may send to. */
export interface Audiences {
  audienceTypes: number[];
  /** An Owner may send to every Institution of the Society at once. */
  allInstitutions: boolean;
  institutionIds: string[];
  /** The sections a teacher leads or teaches. */
  sectionIds: string[];
}

/** ANN-01: an announcement as written, with the one target its audience needs. */
export interface NewAnnouncement {
  audienceType: number;
  /** Left out for an Owner's message to every Institution, and where the target says which it is. */
  institutionId?: string;
  targetSectionId?: string;
  targetStudentId?: string;
  targetStaffMemberId?: string;
  title: string;
  body: string;
}

export interface SentAnnouncement {
  id: string;
  recipientCount: number;
}

/** The one student or staff member a message is written to, from their profile. */
export interface NotifyTarget {
  audience: typeof AUDIENCE.student | typeof AUDIENCE.staffMember;
  id: string;
  name: string;
}
