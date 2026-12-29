import type { Translate } from '@/words/words';
import type { ErrorWords } from '../errors';

/** The codes IMP-01 to IMP-03 add (API design 10.8). */
export const IMPORT_ERRORS: ErrorWords = {
  FILE_NOT_READY: 'errorImportFileNotReady',
  IMPORT_ALREADY_RUNNING: 'errorImportAlreadyRunning',
  YEAR_NOT_ACTIVE: 'errorStudentYearNotActive',
  NOT_FOUND: 'errorImportNotFound',
};

/** A look at a run (IMP-03): a 404 there means the run itself is gone, which happens 7 days after it ends. */
export const RUN_ERRORS: ErrorWords = { ...IMPORT_ERRORS, NOT_FOUND: 'errorImportRunGone' };

/** The `error` of a run the worker gave up on after it had read the file: the rows it added are kept. */
export const STOPPED_PART_WAY = 'IMPORT_FAILED';

/** Why a run that read no row failed. */
export function failureText(t: Translate, code: string): string {
  if (code === 'CSV_HEADER_INVALID') return t('errorImportHeaderInvalid');
  if (code === 'CSV_TOO_LARGE') return t('errorImportTooLarge');
  if (code === 'CSV_UNREADABLE') return t('errorImportUnreadable');
  return t('errorImportFailed');
}
