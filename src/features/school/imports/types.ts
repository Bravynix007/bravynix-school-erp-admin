import type { QueryKey } from '@tanstack/react-query';
import type { Route } from 'next';
import type { Translate, WordKey } from '@/words/words';

/** `runStatus` of an import (API design 16.2): 1 Queued and 2 Running are still to be settled. */
export const RUN_DONE = 3;
export const RUN_FAILED = 4;

/** A row of the file that was refused. `row` counts the header as row 1; the texts are the server's words. */
export interface RowMistake {
  row: number;
  /** `null` when the row as a whole is wrong, such as one with a comma too many. */
  column: string | null;
  /** What the file holds in `column`; `null` when the cell is empty. */
  value: string | null;
  message: string;
  fix: string | null;
}

/** An import, or a check of a file, as IMP-03 tells it (API design 10.8). */
export interface ImportRun {
  id: string;
  /** It only checks the file: nothing of it is saved. */
  checkOnly: boolean;
  runStatus: number;
  result: {
    /** The data rows of the file; `null` until the worker has read it. */
    totalRows: number | null;
    processedRows: number;
    /** The rows added; for a check, the rows that are ready to add. */
    importedRows: number;
    skippedRows: number;
    /** A section now holds more students than its capacity. A check does not say. */
    overCapacity: boolean;
    /** Up to 1,000 mistakes, one for each wrong column of a refused row. */
    rowErrors: RowMistake[];
  };
  /** Why a failed run read no row, or stopped. */
  error: { code: string } | null;
}

/** IMP-02's body. */
export interface StartImport {
  institutionId: string;
  importType: number;
  fileId: string;
  /** The year the students join; staff name none. */
  academicYearId?: string;
  checkOnly: boolean;
}

/** What a file adds, with everything the screens say of it. */
export interface ImportKind {
  /** `importType` of IMP-02. */
  type: number;
  /** The sample file: `imports/templates/{template}`. */
  template: string;
  /** The title of its page. */
  title: WordKey;
  /** The list the records are added to, and its title. */
  list: Route;
  listTitle: WordKey;
  /** The records join an academic year, which is chosen with the file. */
  forYear: boolean;
  /** The columns of the file, in the order of the sample. */
  columns: readonly { name: string; required: boolean; help: WordKey }[];
  /** While the rows are being added. */
  addingTitle: WordKey;
  /** That the screen may be left while they are. */
  leave: WordKey;
  /** The button that adds the rows a check found ready, when none has a mistake. */
  addAll: (t: Translate, count: number) => string;
  done: (t: Translate, imported: number, skipped: number) => string;
  /** For an import the worker gave up on part-way. */
  stopped: (t: Translate, imported: number, skipped: number) => string;
  /** What is read again once rows are added. */
  changes: readonly QueryKey[];
}
