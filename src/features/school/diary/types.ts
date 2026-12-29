/** One diary entry (DIA-01, API design 10.14a). `teacher` is null for one written by an admin with no staff record. */
export interface DiaryEntry {
  id: string;
  version: number;
  sectionId: string;
  subject: { id: string; name: string };
  /** `YYYY-MM-DD`. */
  diaryDate: string;
  description: string;
  teacher: { id: string; displayName: string } | null;
}

/** A subject the person may write the diary for in a section (DIA-05). */
export interface DiarySubject {
  id: string;
  name: string;
}

/** What the form of an entry holds: DIA-02 sends all of it, DIA-03 what changed. */
export interface DiaryFields {
  subjectId: string;
  diaryDate: string;
  description: string;
}
