/** One of the person's own notes (NOTE-01): private, so no other person or role reads it. */
export interface Note {
  id: string;
  /** Optional: a note may be only its text. */
  title: string | null;
  content: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

/** What the form of a note sends; a `null` title takes the title away. */
export interface NoteFields {
  title: string | null;
  content: string;
}
