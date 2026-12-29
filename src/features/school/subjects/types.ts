/** One subject of the Society, taught in any of its Institutions (API design 10.4i). */
export interface Subject {
  id: string;
  name: string;
  /** The short code the school uses, such as MATH; unique among the Society's subjects when set. */
  code: string | null;
  version: number;
}

/** What the form holds, as typed. */
export interface SubjectFields {
  name: string;
  code: string;
}
