import { ApiError } from '@/lib/api/api-error';
import type { Translate, WordKey } from '@/words/words';
import { roleErrorMessage } from './roles';

/** Copy for a school page that reads records (API design 8); `notFound` is the page's own word for a 404. */
export function schoolErrorMessage(t: Translate, error: unknown, notFound?: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'FORBIDDEN') return t('errorForbidden');
    if (error.code === 'NOT_FOUND' && notFound) return notFound;
    if (error.code === 'CHILD_ACCESS_BLOCKED') return t('errorChildAccessBlocked');
    if (error.code === 'VERSION_CONFLICT') return t('errorVersionConflict');
  }
  return roleErrorMessage(t, error);
}

/** The codes that mean something of their own on one screen, and the word each of them has there. */
export type ErrorWords = Partial<Record<string, WordKey>>;

/** What sending a file can be refused for (API design 15.1). */
export const UPLOAD_ERRORS: ErrorWords = {
  FILE_EMPTY: 'errorFileEmpty',
  FILE_TOO_LARGE: 'errorFileTooLarge',
  FILE_TYPE_NOT_ALLOWED: 'errorFileTypeNotAllowed',
  FILE_CHECK_FAILED: 'errorFileCheckFailed',
  UPLOAD_NOT_FOUND: 'errorFileNotArrived',
  UPLOAD_FAILED: 'errorFileRefused',
  NOT_FOUND: 'errorFileSchoolNotFound',
};

/** As {@link schoolErrorMessage}, with a screen's own words for the codes it knows better. */
export function ownErrorMessage(t: Translate, error: unknown, words: ErrorWords): string {
  const word = error instanceof ApiError ? words[error.code] : undefined;
  return word ? t(word as 'errorGeneric') : schoolErrorMessage(t, error);
}
