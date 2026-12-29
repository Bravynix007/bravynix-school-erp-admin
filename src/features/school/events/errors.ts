import type { ErrorWords } from '../errors';

/** What EVT-03 and EVT-05 are refused for. */
export const EVENT_ERRORS: ErrorWords = { NOT_FOUND: 'errorEventNotFound' };

/** What EVT-02, EVT-04 and EVT-06 are refused for (API design 10.26). */
export const EVENT_WRITE_ERRORS: ErrorWords = {
  ...EVENT_ERRORS,
  SCOPE_NOT_ALLOWED: 'errorEventScopeNotAllowed',
  // The picture was removed before the event was saved.
  FILE_NOT_READY: 'errorFileNotArrived',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
};

/**
 * The app's words for a refusal that names a field: an end before the start, a picture of another Institution, a
 * holiday for nobody and a choice taken away meanwhile. Any other keeps the server's.
 */
export function eventFieldWords(field: string): ErrorWords {
  return {
    ...(field === 'endDate' && { OUT_OF_RANGE: 'errorEventEndBeforeStart' }),
    ...(field === 'institutionId' && { INVALID_VALUE: 'errorEventPictureInstitution' }),
    ...(field === 'holidayForStudents' && { REQUIRED: 'errorEventHolidayWho' }),
    REFERENCE_INACTIVE: 'errorReferenceInactive',
  };
}
