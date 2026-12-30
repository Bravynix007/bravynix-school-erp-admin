import { ApiError } from '@/lib/api/api-error';
import type { FieldError } from '@/lib/api/envelope';
import { decimalShape } from '@/lib/dom/decimal';
import type { Translate } from '@/words/words';
import { ownErrorMessage, type ErrorWords } from '../errors';
import type { MarksLine, MarksSheet } from './types';

/** What a person has in one student's row: marks as typed, empty when none, or Absent. */
export interface MarkEntry {
  marks: string;
  isAbsent: boolean;
}

/** What a box for a mark takes, as the app's does: up to four digits, a point and two decimals. */
export const MARKS_SHAPE = decimalShape(4);

/** Each student's row as the sheet holds it. */
export function entriesOf(sheet: MarksSheet): Record<string, MarkEntry> {
  const lines = new Map(sheet.lines.map((line) => [line.studentEnrolmentId, line]));
  return Object.fromEntries(
    sheet.roster.map(({ studentEnrolmentId }) => {
      const line = lines.get(studentEnrolmentId);
      // 40 for 40.0 and 87.5 as it is: a mark as it would be typed.
      const marks = line?.obtainedMarks?.toString() ?? '';
      return [studentEnrolmentId, { marks, isAbsent: line?.isAbsent ?? false }];
    }),
  );
}

/** The field a refusal of one student's mark names. */
export const markField = (studentEnrolmentId: string) => `mark.${studentEnrolmentId}`;

const NOTHING_TO_SAVE = 'MARKS_NONE';

/**
 * What to say under a student for `code`; `else` for a code with no words of its own. No `maxMarks` for what the
 * server refused: the paper's has changed since it was read, so the one on screen is not the one to name.
 */
function underWords(t: Translate, code: string, maxMarks: number | undefined, otherwise: string): string {
  switch (code) {
    case 'REQUIRED':
      return t('errorMarksFieldRequired');
    case 'INVALID_NUMBER':
      return t('errorNumberInvalid');
    case 'MARKS_ABOVE_MAX':
      return maxMarks === undefined ? t('errorMarksAboveMax') : t('errorMarksFieldAbove', { max: maxMarks });
    case 'STUDENT_NOT_IN_SECTION':
      return t('errorMarksFieldNotInSection');
    default:
      return otherwise;
  }
}

export const refusal = (code: string, errors: FieldError[] = []) => new ApiError(400, code, '', null, errors);

/** What is wrong with a mark as typed, if anything, for a paper marked out of `maxMarks`. */
export function markProblem(typed: string, maxMarks: number): 'INVALID_NUMBER' | 'MARKS_ABOVE_MAX' | null {
  if (Number.isNaN(Number(typed))) return 'INVALID_NUMBER';
  return Number(typed) > maxMarks ? 'MARKS_ABOVE_MAX' : null;
}

/** What is said under one mark's box for `code`. */
export const markRefusal = (t: Translate, field: string, code: string, maxMarks: number): FieldError => ({
  field,
  code,
  message: underWords(t, code, maxMarks, ''),
});

/**
 * The lines to send, or what is wrong with what is in the rows. A student with nothing typed is left out of a Draft;
 * with `requireAll`, for a submit and for a correction of a Submitted sheet, every student needs marks or Absent.
 */
export function linesToSend(
  t: Translate,
  sheet: MarksSheet,
  entries: Record<string, MarkEntry>,
  requireAll: boolean,
): { lines: MarksLine[]; problems: null } | { lines: null; problems: ApiError } {
  const lines: MarksLine[] = [];
  const problems: FieldError[] = [];
  const { maxMarks } = sheet.paper;
  // A save replaces each line whole, so a remark already on it goes back with it.
  const remarks = new Map(sheet.lines.map((line) => [line.studentEnrolmentId, line.remarks]));
  for (const { studentEnrolmentId } of sheet.roster) {
    const entry = entries[studentEnrolmentId]!;
    const line = { studentEnrolmentId, remarks: remarks.get(studentEnrolmentId) ?? null };
    const typed = entry.marks.trim();
    if (entry.isAbsent) lines.push({ ...line, isAbsent: true, obtainedMarks: null });
    else if (typed || requireAll) {
      const code = typed ? markProblem(typed, maxMarks) : 'REQUIRED';
      if (code) problems.push(markRefusal(t, markField(studentEnrolmentId), code, maxMarks));
      else lines.push({ ...line, isAbsent: false, obtainedMarks: Number(typed) });
    }
  }
  if (problems.length > 0) return { lines: null, problems: refusal('VALIDATION_FAILED', problems) };
  if (lines.length === 0) return { lines: null, problems: refusal(NOTHING_TO_SAVE) };
  return { lines, problems: null };
}

/**
 * The server names a mark by its place in what was sent (`lines[2].obtainedMarks`), matched by `place`, whose first
 * group is the number: said instead under the field of the row that was sent there, as `fields` has them.
 */
export function underRows(t: Translate, error: unknown, place: RegExp, fields: string[]): unknown {
  if (!(error instanceof ApiError)) return error;
  let named = false;
  const errors = error.fieldErrors.map((one) => {
    const at = place.exec(one.field)?.[1];
    const field = at === undefined ? undefined : fields[Number(at)];
    if (!field) return one;
    named = true;
    return { field, code: one.code, message: underWords(t, one.code, undefined, one.message) };
  });
  if (!named) return error;
  return new ApiError(error.status, error.code, error.message, error.requestId, errors, error.details);
}

/** A refusal of a sheet's save, said under its students. */
export const underStudents = (t: Translate, error: unknown, sent: MarksLine[]) =>
  underRows(
    t,
    error,
    /^lines\[(\d+)\]\./,
    sent.map((line) => markField(line.studentEnrolmentId)),
  );

/** The codes a marks sheet's calls add to the usual ones (API design 10.14, 10.15). */
export const MARKS_ERRORS: ErrorWords = {
  MARKS_ABOVE_MAX: 'errorMarksAboveMax',
  SHEET_NOT_EDITABLE: 'errorMarksNotEditable',
  INVALID_STATE: 'errorMarksStateChanged',
  STUDENT_NOT_IN_SECTION: 'errorMarksNotInSection',
  NOT_ASSIGNED: 'errorMarksNotAssigned',
  NOT_FOUND: 'errorMarksPaperNotFound',
  RESULT_PUBLISHED: 'errorMarksResultPublished',
  CURRENT_YEAR_REQUIRED: 'errorCurrentYearRequired',
};

/** The sentence above the buttons; what names students is summed up here and said under each. */
export function marksErrorMessage(t: Translate, error: unknown): string {
  if (error instanceof ApiError) {
    const marks = error.fieldErrors.filter((one) => one.field.startsWith('mark.'));
    if (marks.length > 0) {
      const blank = error.code === 'VALIDATION_FAILED' && marks.every((one) => one.code === 'REQUIRED');
      // Not the app's sentence for them, which says they are shown below it: here it stands under them.
      return t(blank ? 'errorMarksIncomplete' : 'webMarksCheckAbove', { count: marks.length });
    }
    if (error.code === NOTHING_TO_SAVE) return t('errorMarksNone');
    if (error.code === 'MARKS_INCOMPLETE') {
      return t('errorMarksIncomplete', { count: Number(error.details.missing ?? 0) });
    }
  }
  return ownErrorMessage(t, error, MARKS_ERRORS);
}

/** What says the sheet, its roll or the paper's maximum is no longer what was read. */
const CHANGED_SINCE_READ = new Set([
  'VERSION_CONFLICT',
  'SHEET_NOT_EDITABLE',
  'INVALID_STATE',
  // Every student on screen has marks before a submit, so the roll has grown.
  'MARKS_INCOMPLETE',
  'STUDENT_NOT_IN_SECTION',
  // No mark over the maximum on screen is sent, so the maximum has come down.
  'MARKS_ABOVE_MAX',
]);

/** Whether a refusal says the marks on screen are not what the server holds. */
export const needsReading = (error: unknown) =>
  error instanceof ApiError && CHANGED_SINCE_READ.has(error.code);

/**
 * Whether a refused step of an admin is about the sheet as it stands, so that the question is closed and the refusal is
 * said with the sheet; any other stays in the question, where it can be tried again.
 */
export const closesStep = (error: unknown) =>
  needsReading(error) || (error instanceof ApiError && error.code === 'RESULT_PUBLISHED');

/** Whether a row is not what the sheet holds. Numbers are compared, not text: "040" is the 40 held. */
export function isChanged(entry: MarkEntry, held: MarkEntry): boolean {
  if (entry.isAbsent !== held.isAbsent) return true;
  if (!entry.marks || !held.marks) return entry.marks !== held.marks;
  return Number(entry.marks) !== Number(held.marks);
}
