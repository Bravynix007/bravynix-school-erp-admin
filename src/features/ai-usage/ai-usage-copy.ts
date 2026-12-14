/** What the operator reads for the codes PLT-47 can return, beyond the shared copy (API design 10.28a, 12). */
export const AI_SETTINGS_ERROR_COPY: Record<string, string> = {
  NOT_FOUND: 'This Institution is no longer active, so its AI settings cannot be changed.',
  INVALID_VALUE: 'Check the cap and try again.',
};

/** The line from which an Institution is told it is close to its cap (PRD 7.15). */
export const NEAR_CAP_PERCENT = 80;
