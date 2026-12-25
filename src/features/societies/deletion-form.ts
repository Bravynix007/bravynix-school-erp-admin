import type { ScheduleDeletionBody } from './types';

/** The most a reason for scheduling without an export may hold (API design 10.4m). */
export const SKIP_REASON_MAX = 500;

/** The days between scheduling a deletion and running it (PRD 9.10). */
export const DELETION_WAIT_DAYS = 30;

/** A school the Super Admin ticks as wanting no copy, and why. */
export interface Skip {
  wanted: boolean;
  reason: string;
}

export interface DeletionForm {
  confirmName: string;
  totpCode: string;
  /** By Institution ID; a school not named here has not been ticked. */
  skips: Record<string, Skip>;
}

export const emptyDeletionForm: DeletionForm = { confirmName: '', totpCode: '', skips: {} };

export const NOT_SKIPPED: Skip = { wanted: false, reason: '' };

/** The field a school's reason is shown beside. */
export const reasonField = (institutionId: string) => `reason:${institutionId}`;

/** What can be told before asking the API; the name itself and the code are the API's to judge. */
export function deletionFormErrors(form: DeletionForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (form.confirmName.trim() === '') errors.confirmName = 'Type the Society’s name to confirm.';
  if (form.totpCode.length !== 6) errors.totpCode = 'Enter the 6-digit code.';
  for (const [institutionId, skip] of Object.entries(form.skips)) {
    if (skip.wanted && skip.reason.trim() === '') {
      errors[reasonField(institutionId)] = 'Say why this school needs no copy.';
    }
  }
  return errors;
}

export function scheduleBody(form: DeletionForm, version: number): ScheduleDeletionBody {
  const skippedExports = Object.entries(form.skips)
    .filter(([, skip]) => skip.wanted)
    .map(([institutionId, skip]) => ({ institutionId, reason: skip.reason.trim() }));
  return {
    confirmName: form.confirmName,
    totpCode: form.totpCode,
    ...(skippedExports.length > 0 ? { skippedExports } : {}),
    version,
  };
}
