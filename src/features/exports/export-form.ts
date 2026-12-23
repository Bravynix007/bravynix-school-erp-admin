import type { StartExportBody } from './types';

/** A legal export's reason, as the API takes it (SDD 13.4): trimmed, 10 to 500 characters. */
export const REASON_LENGTH = { min: 10, max: 500 } as const;

export interface ExportForm {
  legal: boolean;
  reason: string;
}

export const emptyExportForm: ExportForm = { legal: false, reason: '' };

/** What the form gets wrong, by API field: a legal export needs its reason. */
export function exportFormErrors(form: ExportForm): Record<string, string> {
  if (!form.legal) return {};
  const length = form.reason.trim().length;
  if (length === 0) return { reason: 'Give the reason for the legal request.' };
  if (length < REASON_LENGTH.min) return { reason: `Write at least ${REASON_LENGTH.min} characters.` };
  if (length > REASON_LENGTH.max) return { reason: `Keep it to ${REASON_LENGTH.max} characters.` };
  return {};
}

/** The PLT-38 body: an ordinary export sends nothing, a legal one its trimmed reason. */
export function exportBody(form: ExportForm): StartExportBody {
  return form.legal ? { includesSensitive: true, reason: form.reason.trim() } : {};
}
