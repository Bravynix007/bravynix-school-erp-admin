/** A predefined class or a class category as a class shows it (API design 10.4j). */
export interface NamedRef {
  id: string;
  code: string;
  name: string;
}

/** One class of an Institution: a predefined class, with a stream for Pre-University, under the school's name for it. */
export interface SchoolClass {
  id: string;
  institutionId: string;
  predefinedClass: NamedRef;
  category: NamedRef;
  streamName: string | null;
  displayName: string;
  code: string | null;
  /** The active sections of the class. */
  sectionCount: number;
  version: number;
}

/** A predefined class the Institution may add, because it offers the class's category. */
export interface ClassChoice {
  id: string;
  name: string;
  category: NamedRef;
}

/** The one category whose classes have streams. */
const STREAM_CATEGORY = 'PRE_UNIVERSITY';

export const allowsStream = (choice: ClassChoice) => choice.category.code === STREAM_CATEGORY;

/** What the form holds, as typed. */
export interface ClassFields {
  /** The predefined class picked to add; it never changes afterwards. */
  choiceId: string;
  streamName: string;
  displayName: string;
  code: string;
}
