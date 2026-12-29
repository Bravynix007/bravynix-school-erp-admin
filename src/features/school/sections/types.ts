import type { NamedRef } from '../classes/types';

/** One section of a class: a predefined section (A, B, ...) under the school's name for it (API design 10.4j). */
export interface Section {
  id: string;
  classId: string;
  predefinedSection: NamedRef;
  displayName: string;
  /** How many students the section is meant for. Only a warning: nothing refuses a number of students. */
  capacity: number | null;
  /** The students placed in it, once the server counts them. */
  currentStudentCount: number | null;
  version: number;
}

/** What the form holds, as typed. */
export interface SectionFields {
  /** The predefined section picked to add; it never changes afterwards. */
  choiceId: string;
  displayName: string;
  capacity: string;
}
