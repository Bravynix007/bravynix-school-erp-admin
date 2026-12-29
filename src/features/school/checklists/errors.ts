import type { ErrorWords } from '../errors';

/** CHK-01 to CHK-09: a checklist that is not the person's, or is already gone, is 404. */
export const CHECKLIST_ERRORS: ErrorWords = { NOT_FOUND: 'errorChecklistNotFound' };

/** The app's words for a refusal that names a field: no point, or more than a checklist holds. */
export function checklistFieldWords(field: string): ErrorWords {
  // `items` are the points of a new checklist, `text` the one added to a checklist that is full.
  if (field === 'items') return { TOO_FEW: 'checklistNeedsPoint', TOO_MANY: 'checklistTooManyPoints' };
  return field === 'text' ? { TOO_MANY: 'checklistTooManyPoints' } : {};
}
