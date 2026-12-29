import { ApiError } from '@/lib/api/api-error';
import type { Translate, WordKey } from '@/words/words';
import { schoolErrorMessage } from '../errors';

/** Copy for the codes INS-02, INS-04 and INS-05 add to the usual ones (API design 10.4c). */
export function institutionErrorMessage(t: Translate, error: unknown): string {
  const words: Record<string, WordKey> = {
    DUPLICATE: 'errorInstitutionDuplicate',
    CATEGORY_IN_USE: 'errorCategoryInUse',
    REFERENCE_INACTIVE: 'errorReferenceInactive',
    VERSION_CONFLICT: 'errorVersionConflict',
  };
  const word = error instanceof ApiError ? words[error.code] : undefined;
  return word
    ? t(word as 'errorVersionConflict')
    : schoolErrorMessage(t, error, t('errorInstitutionNotFound'));
}
