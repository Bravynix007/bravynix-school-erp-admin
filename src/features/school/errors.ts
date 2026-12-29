import { ApiError } from '@/lib/api/api-error';
import type { Translate, WordKey } from '@/words/words';
import { roleErrorMessage } from './roles';

/** Copy for a school page that reads records (API design 8); `notFound` is the page's own word for a 404. */
export function schoolErrorMessage(t: Translate, error: unknown, notFound?: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'FORBIDDEN') return t('errorForbidden');
    if (error.code === 'NOT_FOUND' && notFound) return notFound;
    if (error.code === 'CHILD_ACCESS_BLOCKED') return t('errorChildAccessBlocked');
  }
  return roleErrorMessage(t, error);
}

/** Copy for a logo that could not be saved: what the upload (API design 15.1) and INS-11 add to the usual codes. */
export function logoErrorMessage(t: Translate, error: unknown): string {
  const words: Record<string, WordKey> = {
    FILE_EMPTY: 'errorFileEmpty',
    FILE_TOO_LARGE: 'errorFileTooLarge',
    FILE_TYPE_NOT_ALLOWED: 'errorFileTypeNotAllowed',
    FILE_CHECK_FAILED: 'errorFileCheckFailed',
    UPLOAD_NOT_FOUND: 'errorFileNotArrived',
    UPLOAD_FAILED: 'errorFileRefused',
    VALIDATION_FAILED: 'errorLogoNotUsable',
    NOT_FOUND: 'errorFileSchoolNotFound',
  };
  const word = error instanceof ApiError ? words[error.code] : undefined;
  return word ? t(word as 'errorFileEmpty') : schoolErrorMessage(t, error);
}
