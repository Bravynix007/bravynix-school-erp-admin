/** What the operator reads for each code PLT-38 and PLT-52 can answer (API design 8.1, 16.3). */
export const START_EXPORT_OVERRIDES: Record<string, string> = {
  EXPORT_ALREADY_RUNNING:
    'An export of this Institution is already running. Wait for it to finish, then start another.',
  NOT_FOUND: 'This Institution no longer exists.',
  IDEMPOTENCY_IN_PROGRESS: 'The export is still being started. Wait a moment, then check the list.',
  IDEMPOTENCY_KEY_REUSED:
    'The first try may have started an export already. Close this, check the list, then try again if it is not there.',
};

export const DOWNLOAD_OVERRIDES: Record<string, string> = {
  EXPORT_NOT_READY: 'This export has not finished, so there is nothing to download yet.',
  NOT_FOUND: 'This export is no longer kept. Exports are removed 7 days after they finish; start a new one.',
};

/** Why a run Failed, by the code the worker left on it. */
export const FAILURE_COPY: Record<string, string> = {
  EXPORT_FAILED: 'The export stopped before it could finish, and no file was made. Start it again.',
};
