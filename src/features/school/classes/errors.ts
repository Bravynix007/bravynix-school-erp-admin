import { ApiError } from '@/lib/api/api-error';
import type { Translate } from '@/words/words';
import { ownErrorMessage, type ErrorWords } from '../errors';

/** The codes CLS-01 to CLS-05 add to the usual ones (API design 10.4j). */
export const CLASS_ERRORS: ErrorWords = {
  DUPLICATE: 'errorClassDuplicate',
  CLASS_NOT_OFFERED: 'errorClassNotOffered',
  STREAM_NOT_ALLOWED: 'errorStreamNotAllowed',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
  HAS_STUDENTS: 'errorClassHasStudents',
  NOT_FOUND: 'errorClassNotFound',
};

/** Under a field: a taken name and a taken class are told apart. */
export const classFieldWords = (field: string): ErrorWords => ({
  ...CLASS_ERRORS,
  DUPLICATE: field.endsWith('displayName') ? 'errorClassNameTaken' : 'errorClassTaken',
});

/** A field of one class of a bulk add, such as `classes[1].displayName`. */
const ITEM = /^classes\[(\d+)\]\./;

/**
 * What Add several says about a refusal. All or nothing, so one that names a class of the request is said with its
 * name, for the person to know which to untick; `names` are the names of those sent, in order.
 */
export function bulkErrorMessage(t: Translate, error: unknown, names: string[]): string {
  if (error instanceof ApiError) {
    for (const refused of error.fieldErrors) {
      const index = ITEM.exec(refused.field)?.[1];
      const name = index === undefined ? undefined : names[Number(index)];
      if (name === undefined) continue;
      const word = classFieldWords(refused.field)[refused.code];
      const reason = word ? t(word as 'errorGeneric') : refused.message;
      return t('classBulkItemRefused', { name, reason });
    }
  }
  return ownErrorMessage(t, error, CLASS_ERRORS);
}
