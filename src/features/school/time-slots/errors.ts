import type { ErrorWords } from '../errors';

/** The codes of a refused field that the app words itself (API design 9.4). */
export const SLOT_FIELD_ERRORS: ErrorWords = {
  DUPLICATE: 'errorTimeSlotDuplicate',
  TIME_SLOT_OVERLAP: 'errorTimeSlotOverlap',
};

/** The codes TTS-01 to TTS-04 add to the usual ones. */
export const SLOT_ERRORS: ErrorWords = {
  ...SLOT_FIELD_ERRORS,
  TIME_SLOT_IN_USE: 'errorTimeSlotInUse',
  CURRENT_YEAR_REQUIRED: 'errorCurrentYearRequired',
  NOT_FOUND: 'errorTimeSlotNotFound',
};
